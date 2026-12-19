/** Windows SQL-backed diagnostic. Reuses an existing admin, performs real
 * permission checks and rollback-only outbox tests. No actual n8n call. */
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createDatabase} from '../src/database/client.js';
import {createAuth,audit} from '../src/modules/auth/service.js';
import {createAutomation} from '../src/modules/automation/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
let db,runtime,stage='configuration',unexpectedHttpStatus;
try{
    const chunks=[];for await(const c of process.stdin)chunks.push(c);
    const credentials=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    db=createDatabase();assert.equal(await db.status(),'connected');const client=db.prisma;
    stage='SQL automation permissions';
    const grant=(await client.$queryRaw`SELECT
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationControl','OBJECT','SELECT') AS int) AS controlRead,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationControl','OBJECT','UPDATE','enabled','COLUMN') AS int) AS controlUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationControl','OBJECT','INSERT') AS int) AS controlInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationControl','OBJECT','DELETE') AS int) AS controlDelete,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationJob','OBJECT','SELECT') AS int) AS jobRead,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationJob','OBJECT','INSERT') AS int) AS jobInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationJob','OBJECT','UPDATE','state','COLUMN') AS int) AS jobUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationJob','OBJECT','UPDATE','eventId','COLUMN') AS int) AS jobRetarget,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationJob','OBJECT','UPDATE','configurationVersion','COLUMN') AS int) AS jobReconfigure,
      CAST(HAS_PERMS_BY_NAME('dbo.AutomationJob','OBJECT','DELETE') AS int) AS jobDelete,
      CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','INSERT') AS int) AS legacyInsert`)[0];
    for(const k of ['controlRead','controlUpdate','jobRead','jobInsert','jobUpdate'])assert.equal(Number(grant[k]),1);
    for(const k of ['controlInsert','controlDelete','jobRetarget','jobReconfigure','jobDelete','legacyInsert'])assert.equal(Number(grant[k]),0);
    console.log('PASS: real SQL automation grants and immutable delivery event identity');
    stage='existing administrator and HTTP protection';
    const key=process.env.AOSMM_AUTH_KEY,config=readConfig({AOSMM_LOG_LEVEL:'silent'}),auth=createAuth(client,key);
    let externalCalls=0;
    const service=createAutomation(client,auth,key,{deliver:async()=>{externalCalls++;throw Error('Network prohibited');}});
    runtime=await startServer({config,port:0,auth,automation:service,databaseStatus:()=>db.status()});
    let token,cookie;
    async function call(path,{method='GET',body,authenticated=true,csrf=true}={}){
        const r=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(token&&authenticated?{Authorization:'Bearer '+token}:{}),...(cookie&&authenticated?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],data:await r.json()};
    }
    const checked=(r,status=200)=>{if(r.status!==status)unexpectedHttpStatus=r.status;assert.equal(r.status,status);return r.data.data;};
    const post=(path,body)=>call(path,{method:'POST',body});
    assert.equal((await call('/automation/control',{authenticated:false})).status,401);
    const login=await post('/auth/login',{email:credentials.email,password:credentials.password}),session=checked(login);
    token=session.accessToken;cookie=login.cookie;assert.ok(session.user.roles.includes('ADMINISTRATOR'));
    const before=checked(await call('/automation/control'));const count=await client.automationJob.count();
    assert.equal((await call('/automation/test',{method:'POST',body:{},csrf:false})).status,403);
    assert.equal((await post('/automation/control',{version:before.version,url:'https://example.test'})).status,400);
    assert.equal((await post('/webhook/aosmm-events',{})).status,404);
    console.log('PASS: protected routes, strict validation, no inbound webhook');
    stage='SQL outbox rollback rehearsal';
    const claims=await auth.authenticate(token),shared=randomBytes(32).toString('hex'),undo='intentional rollback: automation diagnostic';
    let eventId,autoEventId,deliveries=0;
    try{
        await client.$transaction(async tx=>{
            const probe=createAutomation({$transaction:fn=>fn(tx)},auth,key,{deliver:async(e,k)=>{assert.equal(k,shared);assert.ok([eventId,autoEventId].includes(e.eventId));assert.equal(e.notificationOnly,true);deliveries++;if(deliveries===1)throw Error('Diagnostic acknowledgement lost');}});
            const c=await probe.configure(claims,{version:before.version,enabled:true,key:shared,approvalAlerts:false,publishingAlerts:false,analyticsAlerts:false});
            assert.equal(c.configured,true);assert.equal(c.enabled,true);assert.ok(!JSON.stringify(c).includes(shared));
            const stored=await tx.automationControl.findUnique({where:{id:'global'}});assert.notEqual(stored.encryptedKey,shared);
            const job=await probe.enqueueTest(claims);eventId=job.eventId;
            assert.equal(job.state,'PENDING');await assert.rejects(probe.enqueueTest(claims),e=>e.status===409);
            // Use the same physical transaction solely to prove SQL writes and state
            // transitions. The production claim commits separately, tested offline.
            assert.equal((await probe.tick()).state,'UNCERTAIN');assert.equal(await probe.tick(),null);
            const first=await tx.automationJob.findUnique({where:{eventId}});assert.equal(first.attempts,1);
            await probe.retry(claims,eventId,1);assert.equal((await probe.tick()).state,'DELIVERED');
            const final=await tx.automationJob.findUnique({where:{eventId}});assert.equal(final.attempts,2);assert.equal(deliveries,2);
            const newer=await probe.configure(claims,{version:c.version,enabled:true,approvalAlerts:true,publishingAlerts:false,analyticsAlerts:false});
            assert.equal(newer.enabled,true);
            const event=await audit(tx,claims.user.id,'POST_SUBMIT','Post',randomUUID());autoEventId=event.id;
            assert.equal((await probe.tick()).state,'DELIVERED');
            assert.equal((await tx.automationJob.findUnique({where:{eventId:autoEventId}})).state,'DELIVERED');
            assert.equal(deliveries,3);
            throw Error(undo);
        },{isolationLevel:'Serializable',timeout:30000});
        assert.fail('Expected rollback');
    }catch(e){assert.equal(e?.message,undo);}
    assert.equal(await client.automationJob.findUnique({where:{eventId}}),null);
    assert.equal(await client.auditEvent.findUnique({where:{id:eventId}}),null);
    assert.equal(await client.automationJob.findUnique({where:{eventId:autoEventId}}),null);
    assert.equal(await client.auditEvent.findUnique({where:{id:autoEventId}}),null);
    assert.equal(await client.automationJob.count(),count);
    assert.equal((await client.automationControl.findUnique({where:{id:'global'}})).version,before.version);
    console.log('PASS: real encrypted control, SQL outbox transitions, reviewed retry, rollback');
    stage='delivery history';
    const listing=checked(await call('/automation/jobs?limit=10'));assert.ok(Array.isArray(listing.items));assert.ok(!JSON.stringify(listing).includes(shared));
    console.log('PASS: real SQL-backed paginated delivery history, no key exposure');
    stage='logout and no external request';
    checked(await post('/auth/logout',{}));assert.equal((await call('/automation/control')).status,401);assert.equal(externalCalls,0);
    console.log('PASS: logout invalidates API access; no external requests or persistent test deliveries');
    console.log('STEP 24 LIVE LOCAL CHECKS PASSED (5/5). Actual n8n connection is optional and not tested.');
}catch(error){
    const code=typeof error?.code==='string'&&/^(P[0-9]{4}|ERR_ASSERTION)$/.test(error.code)?' ['+error.code+']':'';
    console.error('STEP 24 LIVE LOCAL CHECKS FAILED at: '+stage+code+(unexpectedHttpStatus?' (HTTP '+unexpectedHttpStatus+')':'')+'. No credentials or database details printed.');process.exitCode=1;
}finally{await runtime?.stop();await db?.close();}

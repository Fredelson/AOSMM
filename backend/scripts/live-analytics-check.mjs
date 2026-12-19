/** Real SQL and loopback HTTP integration. All simulated measurements and
 * publication receipts are rolled back; no external network is permitted. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase} from '../src/database/client.js';
import {createAuth} from '../src/modules/auth/service.js';
import {createWorkspace} from '../src/modules/workspace/service.js';
import {createStorage} from '../src/modules/workspace/storage.js';
import {createQueue} from '../src/modules/queue/service.js';
import {createAnalytics} from '../src/modules/analytics/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
let db,runtime,stage='configuration',unexpectedHttpStatus;
try{
    const chunks=[];for await(const c of process.stdin)chunks.push(c);
    const credentials=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    db=createDatabase();assert.equal(await db.status(),'connected');const client=db.prisma;
    stage='SQL analytics permissions';
    const grant=(await client.$queryRaw`SELECT
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsPostSnapshot','OBJECT','SELECT') AS int) AS postRead,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsPostSnapshot','OBJECT','INSERT') AS int) AS postInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsPostSnapshot','OBJECT','UPDATE') AS int) AS postUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsPostSnapshot','OBJECT','DELETE') AS int) AS postDelete,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsAccountSnapshot','OBJECT','SELECT') AS int) AS accountRead,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsAccountSnapshot','OBJECT','INSERT') AS int) AS accountInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsAccountSnapshot','OBJECT','UPDATE') AS int) AS accountUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsAccountSnapshot','OBJECT','DELETE') AS int) AS accountDelete,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsControl','OBJECT','UPDATE','enabled','COLUMN') AS int) AS controlUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsControl','OBJECT','INSERT') AS int) AS controlInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.AnalyticsControl','OBJECT','DELETE') AS int) AS controlDelete`)[0];
    for(const k of ['postRead','postInsert','accountRead','accountInsert','controlUpdate'])assert.equal(Number(grant[k]),1);
    for(const k of ['postUpdate','postDelete','accountUpdate','accountDelete','controlInsert','controlDelete'])assert.equal(Number(grant[k]),0);
    console.log('PASS: SQL analytics permissions and append-only history');
    stage='existing administrator and protected routes';
    const key=process.env.AOSMM_AUTH_KEY,config=readConfig({AOSMM_LOG_LEVEL:'silent'}),auth=createAuth(client,key),storage=createStorage(),queue=createQueue(client,auth,{executionEnabled:true});
    let providerCalls=0;const network=async()=>{providerCalls++;throw Error('External networking forbidden');},opts={verify:network,provider:{post:network,account:network}};
    const analytics=createAnalytics(client,auth,key,opts);
    runtime=await startServer({config,port:0,auth,queue,analytics,workspace:createWorkspace(client,auth,storage,queue),databaseStatus:()=>db.status()});
    let token,cookie;
    async function call(path,{method='GET',body,authenticated=true,csrf=true,binary=false}={}){
        const r=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(token&&authenticated?{Authorization:'Bearer '+token}:{}),...(cookie&&authenticated?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],data:binary&&r.ok?Buffer.from(await r.arrayBuffer()):await r.json()};
    }
    const checked=(r,status=200)=>{if(r.status!==status)unexpectedHttpStatus=r.status;assert.equal(r.status,status);return r.data.data;};
    const post=(path,body)=>call(path,{method:'POST',body});
    assert.equal((await call('/analytics/control',{authenticated:false})).status,401);
    const login=await post('/auth/login',{email:credentials.email,password:credentials.password}),session=checked(login);token=session.accessToken;cookie=login.cookie;
    assert.ok(session.user.roles.includes('ADMINISTRATOR'));
    const ctl=checked(await call('/analytics/control'));assert.equal(typeof ctl.enabled,'boolean');
    assert.equal((await call('/analytics/control',{method:'POST',csrf:false,body:{enabled:!ctl.enabled,version:ctl.version}})).status,403);
    console.log('PASS: existing admin authentication, protected analytics and CSRF');
    stage='actual approval and historical data transaction';
    const v={contentType:'post',title:'STEP 23 DIAGNOSTIC '+randomUUID(),caption:'Local diagnostic, never publish.',campaign:'Diagnostic',expiresOn:'',platformCaptions:{},mediaIds:[],platforms:['x'],scheduleMode:'afterApproval',scheduleDate:'',scheduleTime:'',timezone:'Asia/Dubai'};
    let p=checked(await post('/workspace/posts',{id:randomUUID(),status:'draft',values:v}),201);
    const action=async name=>checked(await post('/workspace/posts/actions',{action:name,items:[{id:p.id,version:p.version}]}))[0];
    p=await action('submit');p=await action('approve');
    const plan=await client.queuePlan.findFirst({where:{revisionId:p.revisionId,platformId:'x'}}),claims=await auth.authenticate(token);
    const undo='intentional rollback: analytics diagnostic';
    let accountKey='diagnostic_'+randomUUID();
    try{
        await client.$transaction(async tx=>{
            const d=await tx.publicationDispatch.create({data:{targetId:plan.targetId,actorId:session.user.id,externalPostId:'DIAGNOSTIC_ONLY',state:'MANUAL_RECORDED',reason:'SQL_DIAGNOSTIC'}});
            const at=new Date(d.createdAt),day=new Date(+at+4*3600000).toISOString().slice(0,10);
            const probe=createAnalytics({$transaction:fn=>fn(tx)},auth,key,{...opts,clock:()=>new Date(+at+1000)});
            const input={targetId:plan.targetId,measuredAt:at.toISOString(),metrics:{likes:0,comments:2}};
            await probe.addPost(claims,input);await assert.rejects(probe.addPost(claims,input),e=>e.status===409);
            const row=await tx.analyticsPostSnapshot.findFirst({where:{targetId:plan.targetId}});assert.equal(Number(row.likes),0);assert.equal(Number(row.comments),2);assert.equal(row.reach,null);
            await probe.addAccount(claims,{platformId:'x',accountId:accountKey,measuredAt:at.toISOString(),followers:42});
            const follower=await tx.analyticsAccountSnapshot.findFirst({where:{platformId:'x',accountId:accountKey}});assert.equal(Number(follower.followers),42);
            const filter={source:'MANUAL',platform:'x',targetId:plan.targetId,from:day,to:day},report=await probe.report(claims,filter);
            assert.equal(report.rows.length,1);assert.equal(report.rows[0].metrics.likes,0);assert.equal(report.rows[0].metrics.reach,null);
            assert.equal((await probe.report(claims,{...filter,source:'API'})).rows.length,0);
            const c=await probe.status(claims),next=await probe.setEnabled(claims,{enabled:!c.enabled,version:c.version});assert.equal(next.enabled,!c.enabled);
            throw Error(undo);
        },{isolationLevel:'Serializable',timeout:20000});
        assert.fail('Expected rollback');
    }catch(e){assert.equal(e?.message,undo);}
    assert.equal(await client.publicationDispatch.findUnique({where:{targetId:plan.targetId}}),null);
    assert.equal(await client.analyticsPostSnapshot.count({where:{targetId:plan.targetId}}),0);
    assert.equal(await client.analyticsAccountSnapshot.count({where:{accountId:accountKey}}),0);
    assert.equal((await client.analyticsControl.findUnique({where:{id:'global'}})).version,ctl.version);
    console.log('PASS: real SQL snapshots, source isolation, opt-in and rollback, no diagnostic counts retained');
    stage='report and workbook HTTP endpoints';
    const day=new Date(Date.now()+4*3600000).toISOString().slice(0,10),q=new URLSearchParams({source:'MANUAL',platform:'x',targetId:plan.targetId,from:day,to:day}).toString();
    assert.equal(checked(await call('/analytics/report?'+q)).rows.length,0);
    const file=await call('/analytics/export?'+q+'&format=xlsx',{binary:true});assert.equal(file.status,200);assert.equal(file.data.readUInt32LE(0),0x04034b50);
    console.log('PASS: SQL-backed report and downloadable Excel workbook');
    stage='archive and logout';p=await action('delete');assert.ok(p.archived);checked(await post('/auth/logout',{}));assert.equal((await call('/analytics/control')).status,401);assert.equal(providerCalls,0);
    console.log('PASS: diagnostic archived, logout and zero external requests');
    console.log('STEP 23 LIVE LOCAL CHECKS PASSED (5/5). No real provider request performed.');
}catch(error){
    const code=typeof error?.code==='string'&&/^(P[0-9]{4}|ERR_ASSERTION)$/.test(error.code)?' ['+error.code+']':'';
    console.error('STEP 23 LIVE LOCAL CHECKS FAILED at: '+stage+code+(unexpectedHttpStatus?' (HTTP '+unexpectedHttpStatus+')':'')+'. No credentials or database details printed.');process.exitCode=1;
}finally{await runtime?.stop();await db?.close();}

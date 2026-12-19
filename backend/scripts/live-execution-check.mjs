/** SQL-backed HTTP diagnostics. No real provider requests or published receipts.
 * The temporary diagnostic post is archived; simulated authorization/handoff rolls back.
 * The direct ARMED/SENDING ledger test is fully rolled back. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase} from '../src/database/client.js';
import {createAuth} from '../src/modules/auth/service.js';
import {createWorkspace} from '../src/modules/workspace/service.js';
import {createStorage} from '../src/modules/workspace/storage.js';
import {createQueue} from '../src/modules/queue/service.js';
import {createExecution} from '../src/modules/execution/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
let db,runtime,stage='configuration',unexpectedHttpStatus;
try{
    const chunks=[];for await(const c of process.stdin)chunks.push(c);
    const credentials=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    db=createDatabase();assert.equal(await db.status(),'connected');const client=db.prisma;
    stage='SQL dispatch permissions';
    const grant=(await client.$queryRaw`SELECT CAST(HAS_PERMS_BY_NAME('dbo.PublicationDispatch','OBJECT','SELECT') AS int) AS canRead,
      CAST(HAS_PERMS_BY_NAME('dbo.PublicationDispatch','OBJECT','INSERT') AS int) AS canInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.PublicationDispatch','OBJECT','UPDATE','state','COLUMN') AS int) AS canUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.PublicationDispatch','OBJECT','UPDATE','targetId','COLUMN') AS int) AS canRetarget,
      CAST(HAS_PERMS_BY_NAME('dbo.PublicationDispatch','OBJECT','DELETE') AS int) AS canDelete,
      CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','INSERT') AS int) AS legacyInsert`)[0];
    for(const k of ['canRead','canInsert','canUpdate'])assert.equal(Number(grant[k]),1);
    for(const k of ['canRetarget','canDelete','legacyInsert'])assert.equal(Number(grant[k]),0);
    console.log('PASS: actual SQL dispatch grants and immutable target');
    stage='administrator and protected route';
    const key=process.env.AOSMM_AUTH_KEY,config=readConfig({AOSMM_LOG_LEVEL:'silent'}),auth=createAuth(client,key),storage=createStorage(),queue=createQueue(client,auth,{executionEnabled:true});
    let providerCalls=0;
    const execution=createExecution(client,auth,storage,key,{verify:async()=>{providerCalls++;throw Error('Network forbidden');},publish:async()=>{providerCalls++;throw Error('Network forbidden');}});
    runtime=await startServer({config,port:0,auth,queue,execution,workspace:createWorkspace(client,auth,storage,queue),databaseStatus:()=>db.status()});
    let token,cookie;
    async function call(path,{method='GET',body,authenticated=true,csrf=true}={}){
        const r=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(token&&authenticated?{Authorization:'Bearer '+token}:{}),...(cookie&&authenticated?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],data:await r.json()};
    }
    const checked=(r,status=200)=>{if(r.status!==status)unexpectedHttpStatus=r.status;assert.equal(r.status,status);return r.data.data;};
    const post=(path,body)=>call(path,{method:'POST',body});
    assert.equal((await call('/execution/'+randomUUID(),{authenticated:false})).status,401);
    const login=await post('/auth/login',{email:credentials.email,password:credentials.password}),session=checked(login);token=session.accessToken;cookie=login.cookie;assert.ok(session.user.roles.includes('ADMINISTRATOR'));
    console.log('PASS: existing administrator and protected execution endpoint');
    stage='actual approval and exact revision';
    const v={contentType:'post',title:'STEP 22 DIAGNOSTIC '+randomUUID(),caption:'Local diagnostic, never publish.',campaign:'',expiresOn:'',platformCaptions:{},mediaIds:[],platforms:['facebook','x'],scheduleMode:'afterApproval',scheduleDate:'',scheduleTime:'',timezone:'Asia/Dubai'};
    let p=checked(await post('/workspace/posts',{id:randomUUID(),status:'draft',values:v}),201);
    const action=async name=>checked(await post('/workspace/posts/actions',{action:name,items:[{id:p.id,version:p.version}]}))[0];
    p=await action('submit');p=await action('approve');
    const plans=await client.queuePlan.findMany({where:{revisionId:p.revisionId}}),fb=plans.find(r=>r.platformId==='facebook'),x=plans.find(r=>r.platformId==='x');
    const detail=checked(await call('/execution/'+fb.targetId));assert.equal(detail.caption,v.caption);assert.equal(detail.dispatch,null);assert.equal(detail.mode,'FACEBOOK_TEXT');
    assert.equal((await call('/execution/'+fb.targetId+'/authorize',{method:'POST',csrf:false,body:{}})).status,403);
    assert.equal((await post('/execution/'+x.targetId+'/authorize',{version:0,connectionVersion:1,expectedAccountId:'42',confirmation:'AUTHORIZE_PUBLICATION'})).status,409);
    console.log('PASS: real approval creates no authorization; unsupported destination and CSRF rejected');
    stage='durable claim transaction rehearsal';
    // Prove the physical ledger and column permissions without leaving an armed test.
    const undo='intentional rollback: execution diagnostic';
    try{
        await client.$transaction(async tx=>{
            await tx.publicationDispatch.create({data:{targetId:fb.targetId,actorId:session.user.id,accountId:'42',connectionVersion:1,state:'ARMED',reason:'SQL_DIAGNOSTIC'}});
            const change=await tx.publicationDispatch.updateMany({where:{targetId:fb.targetId,version:1},data:{state:'SENDING',reason:'DURABLE_CLAIM',version:{increment:1}}});assert.equal(change.count,1);
            const row=await tx.publicationDispatch.findUnique({where:{targetId:fb.targetId}});assert.equal(row.state,'SENDING');assert.equal(row.version,2);
            throw Error(undo);
        },{isolationLevel:'Serializable'});
        assert.fail('Expected rollback');
    }catch(e){assert.equal(e?.message,undo);}
    assert.equal(await client.publicationDispatch.findUnique({where:{targetId:fb.targetId}}),null);
    console.log('PASS: actual SQL one-shot claim and rollback; no test authorization retained');
    stage='tracked manual handoff and archived diagnostic';
    const paused=(await client.queueControl.findUnique({where:{id:'global'}})).paused;
    if(paused)assert.equal((await post('/execution/'+x.targetId+'/manual',{version:0})).status,409);
    else{
        const claims=await auth.authenticate(token),undoManual='intentional rollback: manual handoff';
        try{
            await client.$transaction(async tx=>{
                // Reuse the real transaction for the service's full manual path.
                const probe=createExecution({$transaction:fn=>fn(tx)},auth,storage,key,{verify:async()=>{throw Error('Network forbidden');},publish:async()=>{throw Error('Network forbidden');}});
                const handoff=await probe.manual(claims,x.targetId,0);assert.equal(handoff.dispatch.state,'MANUAL');assert.equal(handoff.caption,v.caption);
                await assert.rejects(probe.manual(claims,x.targetId,0),e=>e.status===409);
                throw Error(undoManual);
            },{isolationLevel:'Serializable'});
            assert.fail('Expected rollback');
        }catch(e){assert.equal(e?.message,undoManual);}
        assert.equal(await client.publicationDispatch.findUnique({where:{targetId:x.targetId}}),null);
    }
    p=await action('delete');assert.ok(p.archived);assert.equal(providerCalls,0);
    assert.equal((await post('/publish',{})).status,404);checked(await post('/auth/logout',{}));assert.equal((await call('/execution/'+x.targetId)).status,401);
    console.log('PASS: manual handoff without publication, archived diagnostic, logout; zero provider requests');
    console.log('STEP 22 LIVE LOCAL CHECKS PASSED (5/5). Real external publication not attempted.');
}catch(error){
    const code=typeof error?.code==='string'&&/^(P[0-9]{4}|ERR_ASSERTION)$/.test(error.code)?' ['+error.code+']':'';
    console.error('STEP 22 LIVE LOCAL CHECKS FAILED at: '+stage+code+(unexpectedHttpStatus?' (HTTP '+unexpectedHttpStatus+')':'')+'. No credentials or database details printed.');process.exitCode=1;
}finally{await runtime?.stop();await db?.close();}

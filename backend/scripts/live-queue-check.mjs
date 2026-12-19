/** Real SQL Server verification using existing administrator input on stdin.
 * Diagnostic post is archived, and original shared pause state is restored.
 * No external account/job or media file is created. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase} from '../src/database/client.js';
import {createAuth,transaction} from '../src/modules/auth/service.js';
import {createWorkspace} from '../src/modules/workspace/service.js';
import {createStorage} from '../src/modules/workspace/storage.js';
import {createQueue} from '../src/modules/queue/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
let db,runtime,stage='configuration',unexpectedHttpStatus;
try{
    const chunks=[];for await(const c of process.stdin)chunks.push(c);
    const credentials=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    db=createDatabase();assert.equal(await db.status(),'connected');const client=db.prisma;
    stage='least privilege';
    const grants=(await client.$queryRaw`SELECT CAST(HAS_PERMS_BY_NAME('dbo.QueuePlan','OBJECT','INSERT') AS int) AS planInsert,
        CAST(HAS_PERMS_BY_NAME('dbo.QueuePlan','OBJECT','DELETE') AS int) AS planDelete,
        CAST(HAS_PERMS_BY_NAME('dbo.QueuePlan','OBJECT','UPDATE','state','COLUMN') AS int) AS stateUpdate,
        CAST(HAS_PERMS_BY_NAME('dbo.QueuePlan','OBJECT','UPDATE','approvalId','COLUMN') AS int) AS approvalUpdate,
        CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','INSERT') AS int) AS publishInsert,
        CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','UPDATE') AS int) AS publishUpdate,
        CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','DELETE') AS int) AS publishDelete`)[0];
    for(const k of ['planInsert','stateUpdate'])assert.equal(Number(grants[k]),1);
    for(const k of ['planDelete','approvalUpdate','publishInsert','publishUpdate','publishDelete'])assert.equal(Number(grants[k]),0);
    console.log('PASS: SQL queue permissions; immutable approval link and disabled publication jobs');
    stage='authentication and control';
    const config=readConfig({AOSMM_LOG_LEVEL:'silent'}),auth=createAuth(client,process.env.AOSMM_AUTH_KEY),queue=createQueue(client,auth);
    runtime=await startServer({config,port:0,auth,queue,workspace:createWorkspace(client,auth,createStorage(),queue),databaseStatus:()=>db.status()});
    let token,cookie;
    async function call(path,{method='GET',body,authenticated=true}={}){
        const r=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],'X-AOSMM-Request':'1',...(token&&authenticated?{Authorization:'Bearer '+token}:{}),...(cookie&&authenticated?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],data:await r.json()};
    }
    const checked=(r,status=200)=>{if(r.status!==status)unexpectedHttpStatus=r.status;assert.equal(r.status,status);return r.data.data;};
    const post=(path,body)=>call(path,{method:'POST',body});
    assert.equal((await call('/queue',{authenticated:false})).status,401);
    const login=await post('/auth/login',{email:credentials.email,password:credentials.password}),session=checked(login);token=session.accessToken;cookie=login.cookie;assert.ok(session.user.roles.includes('ADMINISTRATOR'));
    let control=checked(await call('/queue')).control;const originalPause=control.paused;
    try{
        control=checked(await post('/queue/control',{paused:!originalPause,version:control.version}));assert.equal(checked(await call('/queue')).control.paused,!originalPause);
        assert.equal((await post('/queue/control',{paused:originalPause,version:control.version-1})).status,409);
    }finally{
        control=checked(await call('/queue')).control;
        if(control.paused!==originalPause)control=checked(await post('/queue/control',{paused:originalPause,version:control.version}));
        assert.equal(control.paused,originalPause);
    }
    console.log('PASS: authenticated shared pause/resume and optimistic concurrency');
    stage='approval and target planning';
    const id=randomUUID(),v={contentType:'post',title:'STEP 20 DIAGNOSTIC '+id,caption:'Installation diagnostic, never publish.',campaign:'',expiresOn:'',platformCaptions:{},mediaIds:[],platforms:['facebook','x'],scheduleMode:'afterApproval',scheduleDate:'',scheduleTime:'',timezone:'Asia/Dubai'};
    let p=checked(await post('/workspace/posts',{id,status:'draft',values:v}),201);
    const plans=revisionId=>client.queuePlan.findMany({where:{revisionId}});
    async function action(action,extra={}){return checked(await post('/workspace/posts/actions',{action,items:[{id:p.id,version:p.version}],...extra}))[0];}
    assert.equal((await plans(p.revisionId)).length,0);
    p=await action('submit');assert.equal((await plans(p.revisionId)).length,0);
    p=await action('approve');const approved=p.revisionId;assert.equal(p.status,'approved');
    let rows=await plans(approved);assert.equal(rows.length,2);assert.ok(rows.every(r=>r.approvalDecision==='APPROVED'));
    assert.equal(rows.find(r=>r.platformId==='facebook').state,originalPause?'PAUSED':'DUE');
    assert.equal(rows.find(r=>r.platformId==='x').state,originalPause?'PAUSED':'MANUAL_REQUIRED');
    assert.equal(await transaction(client,tx=>queue.syncPost(tx,id)),0);
    assert.equal((await plans(approved)).length,2);
    checked(await post('/queue/reconcile',{}));assert.equal((await plans(approved)).length,2);
    const xTarget=rows.find(r=>r.platformId==='x').targetId,facebookTarget=rows.find(r=>r.platformId==='facebook').targetId;
    assert.equal((await post('/queue/manual/'+facebookTarget,{})).status,404);
    if(originalPause)assert.equal((await post('/queue/manual/'+xTarget,{})).status,409);
    else{const prepared=checked(await post('/queue/manual/'+xTarget,{}));assert.equal(prepared.caption,v.caption);assert.equal(prepared.published,false);}

    console.log('PASS: real approval creates exactly one immutable SQL plan per target; idempotent reconciliation');
    stage='edit approved post and invalidate old revision plans';
    p=await action('edit',{values:{caption:'Edited diagnostic, requires new approval.'}});assert.equal(p.status,'pendingApproval');
    rows=await plans(approved);assert.equal(rows.length,2);assert.ok(rows.every(r=>r.state==='INVALIDATED'));assert.equal((await plans(p.revisionId)).length,0);
    assert.equal((await post('/queue/manual/'+xTarget,{})).status,409);
    console.log('PASS: editing invalidates both old plans; unapproved revision has no queue plans');
    stage='fresh administrator approval and revision plans';
    p=await action('approve');const fresh=p.revisionId;assert.equal(p.status,'approved');assert.notEqual(fresh,approved);
    rows=await plans(fresh);assert.equal(rows.length,2);assert.ok(rows.every(r=>r.approvalDecision==='APPROVED'));
    console.log('PASS: fresh approval creates exactly two new revision-bound plans');
    stage='archive and invalidate new plans';
    p=await action('delete');assert.ok(p.archived);rows=await plans(fresh);assert.equal(rows.length,2);assert.ok(rows.every(r=>r.state==='INVALIDATED'));
    // The restricted app principal must not read or write PublicationJob.
    // The Windows-authenticated installer independently checks total job count
    // before and after live diagnostics. No publication-table grant is needed.
    console.log('PASS: actual revision invalidation, fresh approval and archive');
    stage='logout and publication prohibition';
    assert.equal((await post('/publish',{})).status,404);
    checked(await post('/auth/logout',{}));assert.equal((await call('/queue')).status,401);
    console.log('PASS: logout revokes queue access; no publish endpoint');
    console.log('STEP 20 LIVE CHECKS PASSED (5/5). Archived diagnostic records retained.');
}catch(error){
    // Only allowlisted diagnostic code and numeric HTTP status are safe to print.
    // Never expose exception messages, stacks, response bodies or SQL details.
    const code=typeof error?.code==='string'&&/^(P[0-9]{4}|ERR_ASSERTION)$/.test(error.code)?' ['+error.code+']':'';
    const status=Number.isInteger(unexpectedHttpStatus)&&unexpectedHttpStatus>=100&&unexpectedHttpStatus<=599?' HTTP '+unexpectedHttpStatus:'';
    console.error('STEP 20 LIVE CHECKS FAILED at: '+stage+code+status+'. No credentials or database details printed.');process.exitCode=1;
}
finally{await runtime?.stop();await db?.close();}

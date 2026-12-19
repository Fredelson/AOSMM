/** Test real queue service and HTTP boundary; SQL engine validation runs separately. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createQueue,queueState,BATCH_SIZE} from '../src/modules/queue/service.js';
import {startQueueWorker} from '../src/modules/queue/worker.js';
import {AuthError} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
const now=new Date('2030-01-01T08:00:00Z'),later=new Date(+now+60000),earlier=new Date(+now-60000);
const admin={id:randomUUID(),roles:[{roleId:'ADMINISTRATOR'}]},staff={id:randomUUID(),roles:[{roleId:'STAFF'}]};
const auth={current:async x=>x.user,authenticate:async t=>{const user=[admin,staff].find(u=>u.id===t);if(!user)throw new AuthError(401,'AUTH_REQUIRED','Sign in');return {user};}};
function fixture(status='approved',platforms=['facebook','x']){
    const id=randomUUID(),revisionId=randomUUID();
    return {id,workspaceOwnerId:admin.id,workspaceStatus:status,archivedAt:null,revisions:[{id:revisionId,revisionNumber:1,title:'Diagnostic post',workspaceJson:'{}',expiresAt:later,
        targets:platforms.map(platformId=>({id:randomUUID(),platformId,scheduledAt:null})),
        approvals:status==='approved'?[{id:randomUUID(),decision:'APPROVED',decidedAt:earlier}]:[]}]};
}
function memory(posts){
    let s={posts,plans:[],audit:[],control:{id:'global',paused:false,version:1,scanCursor:null,lastTickAt:null}};
    const pFor=r=>s.posts.find(p=>p.revisions.some(v=>v.id===r.revisionId));
    const dataUpdate=(r,data)=>{for(const [k,v] of Object.entries(data))r[k]=v?.increment?r[k]+v.increment:v;};
    const db={
        get state(){return s;},
        async $transaction(fn){const before=structuredClone(s);try{return await fn(db);}catch(e){s=before;throw e;}},
        post:{findUnique:async({where})=>{const p=s.posts.find(p=>p.id===where.id);return p?{...p,revisions:p.revisions.slice(0,1)}:null;},
            findMany:async({where,take})=>s.posts.filter(p=>p.workspaceOwnerId&&!p.archivedAt&&where.workspaceStatus.in.includes(p.workspaceStatus)&&(!where.id||p.id>where.id.gt)).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,take)},
        queuePlan:{
            updateMany:async({where,data})=>{const rows=s.plans.filter(r=>where.targetId?r.targetId===where.targetId&&r.state===where.state:
                pFor(r)?.id===where.target.revision.postId&&!where.state.notIn.includes(r.state)&&(!where.revisionId||r.revisionId!==where.revisionId.not));rows.forEach(r=>{dataUpdate(r,data);r.updatedAt=now;});return {count:rows.length};},
            findUnique:async({where,include})=>{const r=s.plans.find(r=>r.targetId===where.targetId);if(!r||!include)return r||null;
                const p=pFor(r),v=p.revisions.find(x=>x.id===r.revisionId),target=v.targets.find(t=>t.id===r.targetId);
                return {...r,approval:v.approvals.find(a=>a.id===r.approvalId),target:{...target,revision:{...v,post:{...p,revisions:p.revisions.slice(0,1)}}}};
            },
            create:async({data})=>{assert.ok(!s.plans.some(r=>r.targetId===data.targetId));s.plans.push({...data,updatedAt:now});},
            findMany:async({where,take})=>s.plans.filter(r=>!where.targetId||r.targetId>where.targetId.gt).sort((a,b)=>a.targetId.localeCompare(b.targetId)).slice(0,take).map(r=>{const p=pFor(r),v=p.revisions.find(v=>v.id===r.revisionId);return {...r,target:{revision:{...v,post:{...p,revisions:p.revisions.slice(0,1)}}}};})
        },
        queueControl:{findUnique:async()=>s.control,update:async({data})=>dataUpdate(s.control,data),
            updateMany:async({where,data})=>{if(s.control.version!==where.version)return {count:0};dataUpdate(s.control,data);return {count:1};}},
        auditEvent:{create:async({data})=>s.audit.push(data)}
    };return db;
}
test('queue readiness is fail closed, expiry precedes pause and X is manual',()=>{
    const p={dueAt:later,platformId:'facebook'};
    assert.equal(queueState(p,false,now).state,'WAITING');
    assert.equal(queueState({...p,dueAt:earlier},false,now).state,'DUE');
    assert.equal(queueState({...p,dueAt:now,platformId:'x'},false,now).state,'MANUAL_REQUIRED');
    assert.equal(queueState({...p,dueAt:now,platformId:'tiktok'},false,now).state,'MANUAL_REQUIRED');
    assert.equal(queueState(p,true,now).state,'PAUSED');
    assert.equal(queueState({...p,expiresAt:now},true,now).state,'EXPIRED');
    assert.equal(queueState({...p,state:'EXPIRED'},false,earlier).state,'EXPIRED');
    assert.equal(queueState(p,false,now,false).state,'INVALIDATED');
});
test('idempotent backfill, distinct platform plans, approval and revision invalidation, expiry, persistent pause',async()=>{
    const p=fixture(),pending=fixture('pendingApproval'),rejected=fixture();rejected.revisions[0].approvals[0].decision='REJECTED';
    const db=memory([p,pending,rejected]);let time=now;const queue=createQueue(db,auth,{clock:()=>time});
    assert.equal((await queue.tick()).changes,2);
    assert.equal((await queue.tick()).changes,0);
    assert.equal(db.state.plans.length,2);assert.equal(db.state.audit.length,2);
    let page=await queue.list({user:admin},1);assert.equal(page.items.length,1);assert.ok(page.nextCursor);
    assert.equal((await queue.list({user:admin},1,page.nextCursor)).items.length,1);
    assert.deepEqual(new Set(db.state.plans.map(x=>x.state)),new Set(['DUE','MANUAL_REQUIRED']));
    await queue.setPaused({user:admin},true,1);
    const reopened=createQueue(db,auth,{clock:()=>time});
    assert.equal((await reopened.list({user:admin},10)).items.every(x=>x.state==='PAUSED'),true);
    await assert.rejects(reopened.setPaused({user:admin},false,1),e=>e.status===409);
    await reopened.setPaused({user:admin},false,2);
    time=later;await queue.tick();assert.ok(db.state.plans.every(x=>x.state==='EXPIRED'));
    const active=db.state.posts.find(x=>x.id===p.id),old=active.revisions[0];const fresh=fixture().revisions[0];fresh.revisionNumber=2;fresh.expiresAt=new Date(+later+60000);
    active.revisions.unshift(fresh);active.workspaceStatus='pendingApproval';
    await db.$transaction(tx=>queue.syncPost(tx,p.id));assert.equal(db.state.plans.length,2);
    active.workspaceStatus='approved';await db.$transaction(tx=>queue.syncPost(tx,p.id));assert.equal(db.state.plans.length,4);
    active.archivedAt=later;await db.$transaction(tx=>queue.syncPost(tx,p.id));
    assert.ok(db.state.plans.filter(x=>x.revisionId!==old.id).every(x=>x.state==='INVALIDATED'));
    assert.equal((await queue.tick()).changes,0);
});
test('bounded persistent scan resumes and backfills beyond the first batch',async()=>{
    const db=memory(Array.from({length:BATCH_SIZE+1},()=>fixture('approved',['facebook'])));
    const q=createQueue(db,auth,{clock:()=>now});
    assert.equal((await q.tick()).more,true);assert.equal(db.state.plans.length,BATCH_SIZE);
    assert.equal((await q.tick()).more,false);assert.equal(db.state.plans.length,BATCH_SIZE+1);
    assert.equal((await q.tick()).changes,0);
});
test('real HTTP queue endpoints require admin and CSRF, reject stale/forged writes, never publish',async()=>{
    const db=memory([fixture()]),queue=createQueue(db,auth,{clock:()=>now}),config=readConfig({AOSMM_LOG_LEVEL:'silent'});
    const runtime=await startServer({config,port:0,auth,queue});
    async function call(path,{user=admin,method='GET',body,csrf=true}={}){
        const r=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(user?{Authorization:'Bearer '+user.id}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:r.status,data:await r.json()};
    }
    try{
        assert.equal((await call('/queue',{user:null})).status,401);
        assert.equal((await call('/queue',{user:staff})).status,403);
        assert.equal((await call('/queue?limit=101')).status,400);
        assert.equal((await call('/queue/control',{method:'POST',body:{paused:true,version:1},csrf:false})).status,403);
        assert.equal((await call('/queue/control',{method:'POST',body:{paused:true,version:1,publish:true}})).status,400);
        assert.equal((await call('/queue/reconcile',{method:'POST',body:{}})).status,200);
        const page=await call('/queue');assert.equal(page.status,200);assert.equal(page.data.data.items.length,2);assert.equal(page.data.data.externalPublishingEnabled,false);
        assert.equal((await call('/queue/control',{method:'POST',body:{paused:true,version:1}})).status,200);
        assert.equal((await call('/queue/control',{method:'POST',body:{paused:false,version:1}})).status,409);
        assert.equal((await call('/publish',{method:'POST',body:{}})).status,404);
    }finally{await runtime.stop();}
});
test('worker non-overlap and shutdown wait for running transaction',async()=>{
    let resolve,calls=0;const worker=startQueueWorker({tick:()=>{calls++;return new Promise(r=>resolve=r);}}, {warn:()=>{}},5);
    await new Promise(r=>setTimeout(r,25));assert.equal(calls,1);
    let stopped=false;const stopping=worker.stop().then(()=>{stopped=true;});assert.equal(stopped,false);resolve();await stopping;
    await new Promise(r=>setTimeout(r,15));assert.equal(calls,1);
});
test('migration binds queue to matching approved target, no existing table changes or publish grants',async()=>{
    const migration=await readFile(new URL('../prisma/migrations/20261219_000004_queue/migration.sql',import.meta.url),'utf8');
    const grants=await readFile(new URL('../prisma/step20-permissions.sql',import.meta.url),'utf8');
    assert.match(migration,/CHECK \(\[approvalDecision\]=N'APPROVED'\)/);
    assert.match(migration,/FOREIGN KEY \(\[approvalId\],\[revisionId\],\[approvalDecision\]\) REFERENCES \[dbo\]\.\[ApprovalDecision\]/);
    assert.match(migration,/PRIMARY KEY CLUSTERED \(\[targetId\]\)/);
    assert.doesNotMatch(migration,/DROP TABLE|ALTER TABLE|INSERT INTO \[dbo\]\.\[PublicationJob\]/i);
    assert.match(grants,/DENY INSERT, UPDATE, DELETE ON OBJECT::dbo\.\[PublicationJob\]/);
});


test('live queue diagnostics preserve publication-table least privilege',async()=>{
    const script=await readFile(new URL('../scripts/live-queue-check.mjs',import.meta.url),'utf8');
    const grants=await readFile(new URL('../prisma/step20-permissions.sql',import.meta.url),'utf8');
    assert.doesNotMatch(script,/\.publicationJob\s*\./i);
    assert.doesNotMatch(grants,/GRANT[^;]+ON OBJECT::dbo\.\[PublicationJob\]/i);
    for(const permission of ['INSERT','UPDATE','DELETE']){
        assert.ok(script.includes("HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','"+permission+"')"));
    }
    assert.match(script,/stage='edit approved post and invalidate old revision plans'/);
    assert.match(script,/stage='fresh administrator approval and revision plans'/);
    assert.match(script,/stage='archive and invalidate new plans'/);
});


test('editing an active approved revision invalidates plans before new approval; archive invalidates fresh plans',async()=>{
    const p=fixture(),db=memory([p]),q=createQueue(db,auth,{clock:()=>now});
    await db.$transaction(tx=>q.syncPost(tx,p.id));
    const old=p.revisions[0],fresh=fixture().revisions[0];fresh.revisionNumber=2;
    p.revisions.unshift(fresh);p.workspaceStatus='pendingApproval';const decision=fresh.approvals.pop();
    await db.$transaction(tx=>q.syncPost(tx,p.id));
    const byRevision=id=>db.state.plans.filter(x=>x.revisionId===id);
    assert.equal(byRevision(old.id).length,2);assert.ok(byRevision(old.id).every(x=>x.state==='INVALIDATED'));
    assert.equal(byRevision(fresh.id).length,0);
    fresh.approvals.push(decision);p.workspaceStatus='approved';
    await db.$transaction(tx=>q.syncPost(tx,p.id));
    assert.equal(byRevision(fresh.id).length,2);assert.ok(byRevision(fresh.id).every(x=>['DUE','MANUAL_REQUIRED'].includes(x.state)));
    p.archivedAt=now;
    await db.$transaction(tx=>q.syncPost(tx,p.id));
    assert.ok(byRevision(fresh.id).every(x=>x.state==='INVALIDATED'));
    assert.ok(byRevision(old.id).every(x=>x.state==='INVALIDATED'));
});

test('manual preparation provides immutable approved caption and media, rejects paused, expired, edited and nonmanual targets',async()=>{
    const p=fixture('approved',['facebook','tiktok','x']),v=p.revisions[0];v.caption='Approved caption';
    v.targets.find(t=>t.platformId==='tiktok').caption='TikTok approved caption';v.media=[{media:{id:randomUUID(),originalName:'test.png',contentType:'image/png',workspaceManaged:true,archivedAt:null}}];
    const db=memory([p]);let time=now;const q=createQueue(db,auth,{clock:()=>time});
    await q.tick();const tik=v.targets.find(t=>t.platformId==='tiktok').id,fb=v.targets.find(t=>t.platformId==='facebook').id;
    const prepared=await q.prepareManual({user:admin},tik);assert.equal(prepared.caption,'TikTok approved caption');assert.equal(prepared.media.length,1);assert.equal(prepared.published,false);
    await assert.rejects(q.prepareManual({user:staff},tik),e=>e.status===403);await assert.rejects(q.prepareManual({user:admin},fb),e=>e.status===404);
    await q.setPaused({user:admin},true,1);await assert.rejects(q.prepareManual({user:admin},tik),e=>e.status===409);
    await q.setPaused({user:admin},false,2);time=later;await assert.rejects(q.prepareManual({user:admin},tik),e=>e.status===409);
    time=now;const current=db.state.posts[0];current.workspaceStatus='pendingApproval';
    await assert.rejects(q.prepareManual({user:admin},tik),e=>e.status===409);
});

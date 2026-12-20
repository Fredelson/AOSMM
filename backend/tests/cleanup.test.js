import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceCleanup} from '../src/modules/workspace/cleanup.js';
import {createQueue} from '../src/modules/queue/service.js';

const admin={id:'admin',roles:[{roleId:'ADMINISTRATOR'}]},staff={id:'staff',roles:[{roleId:'STAFF'}]};
const auth={current:async claims=>claims.user};
function fixture(){
    let state={posts:[{id:'a',workspaceOwnerId:'admin',archivedAt:null,workspaceVersion:1},{id:'b',workspaceOwnerId:'admin',archivedAt:new Date(),workspaceVersion:2},{id:'legacy',workspaceOwnerId:null,archivedAt:null}],
        media:[{id:'m',workspaceManaged:true,archivedAt:null,workspaceVersion:1,post:'a'},{id:'protected',workspaceManaged:true,archivedAt:null,workspaceVersion:1,post:'legacy'}],
        plans:[{targetId:'1',post:'a',state:'WAITING'},{targetId:'2',post:'a',state:'DUE'},{targetId:'3',post:'b',state:'INVALIDATED'},{targetId:'4',post:'a',state:'DUE'}],
        dispatches:[{targetId:'1',state:'ARMED',version:1},{targetId:'2',state:'PUBLISHED',externalPostId:'page_123',version:4},{targetId:'3',state:'UNCERTAIN',version:3},{targetId:'4',state:'ARMED',version:2}],
        audit:[],connections:[{encryptedToken:'unchanged'}]};
    const owner=id=>state.posts.find(p=>p.id===id);
    const apply=(r,d)=>{for(const [k,v] of Object.entries(d))r[k]=v?.increment?r[k]+v.increment:v;};
    const matches=(table,r,w)=>{
        if(table==='posts')return r.workspaceOwnerId!==null&&r.archivedAt===null;
        if(table==='media')return r.workspaceManaged&&r.archivedAt===null&&(!w.revisions||owner(r.post).archivedAt!==null);
        const p=table==='plans'?r:state.plans.find(x=>x.targetId===r.targetId);
        return Boolean(owner(p.post).workspaceOwnerId)&&(w.state?.notIn?!w.state.notIn.includes(r.state):r.state===w.state);
    };
    const model=table=>({
        count:async({where})=>state[table].filter(r=>matches(table,r,where)).length,
        updateMany:async({where,data})=>{const rows=state[table].filter(r=>matches(table,r,where));rows.forEach(r=>apply(r,data));return {count:rows.length};}
    });
    const db={get state(){return state;},post:model('posts'),mediaAsset:model('media'),queuePlan:model('plans'),publicationDispatch:model('dispatches'),
        auditEvent:{create:async({data})=>{state.audit.push(data);}},
        async $transaction(fn){const before=structuredClone(state);try{return await fn(db);}catch(error){state=before;throw error;}}
    };
    return db;
}
test('preview is read-only; archive cancels unsent targets, preserves receipts and protected media',async()=>{
    const db=fixture(),before=structuredClone(db.state);
    await assert.rejects(workspaceCleanup(db,auth,{user:staff},{apply:true}),e=>e.status===403);
    const preview=await workspaceCleanup(db,auth,{user:admin});
    assert.equal(preview.before.posts,1);assert.equal(preview.before.pendingPublications,2);
    assert.deepEqual(db.state,before);
    const result=await workspaceCleanup(db,auth,{user:admin},{apply:true});
    assert.deepEqual(result.removed,{posts:1,media:1,queuePlans:3,pendingPublications:2});
    assert.equal(result.after.posts,0);assert.equal(result.after.media,1);assert.equal(result.after.pendingPublications,0);
    assert.deepEqual(db.state.dispatches[1],before.dispatches[1]);assert.deepEqual(db.state.dispatches[2],before.dispatches[2]);
    assert.equal(db.state.media[1].archivedAt,null);assert.deepEqual(db.state.connections,before.connections);
    assert.equal(db.state.audit[0].action,'WORKSPACE_CONTENT_ARCHIVED');
    assert.deepEqual((await workspaceCleanup(db,auth,{user:admin},{apply:true})).removed,{posts:0,media:0,queuePlans:0,pendingPublications:0});
});
test('active durable claim and failed audit both prevent committed archival',async()=>{
    const db=fixture();db.state.dispatches[0].state='SENDING';const before=structuredClone(db.state);
    await assert.rejects(workspaceCleanup(db,auth,{user:admin},{apply:true}),e=>e.status===409);
    assert.deepEqual(db.state,before);
    db.state.dispatches[0].state='ARMED';const armed=structuredClone(db.state);
    db.auditEvent.create=async()=>{throw Error('audit unavailable');};
    await assert.rejects(workspaceCleanup(db,auth,{user:admin},{apply:true}),/audit unavailable/);
    assert.deepEqual(db.state,armed);
});
test('active queue scope filters archived and invalidated records before pagination; history is unfiltered',async()=>{
    const where=[];
    const db={$transaction:async fn=>fn(db),queueControl:{findUnique:async()=>({paused:false,version:1})},
        queuePlan:{findMany:async args=>{where.push(args.where);return [];}}};
    const queue=createQueue(db,auth,{executionEnabled:true});
    await queue.list({user:admin},50,undefined,'active');
    await queue.list({user:admin},50,undefined,'all');
    assert.deepEqual(where[0],{state:{not:'INVALIDATED'},target:{revision:{post:{archivedAt:null,workspaceOwnerId:{not:null}}}}});
    assert.deepEqual(where[1],{});
});

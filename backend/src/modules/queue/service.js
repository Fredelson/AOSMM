/** Approval-bound scheduling, not social publishing. No external network calls.
 * A plan is unique per immutable platform target and approved revision.
 */
import {admin,audit,transaction,AuthError} from '../auth/service.js';
import {MANUAL_PLATFORMS} from '../social/provider.js';
import {forbidden,conflict} from '../workspace/validation.js';
import {cancelArchivedPost} from '../workspace/cleanup.js';
export const CONTROL_ID='global', BATCH_SIZE=20;
const terminal=['EXPIRED','INVALIDATED'];
const approvedStatuses=['approved','scheduled'];
const revisionInclude={targets:true,approvals:{take:2,orderBy:{decidedAt:'desc'}}};
const postInclude={revisions:{take:1,orderBy:{revisionNumber:'desc'},include:revisionInclude}};
const currentRevision={take:1,orderBy:{revisionNumber:'desc'},select:{id:true}};
const includes={target:{include:{revision:{include:{post:{include:{revisions:currentRevision}}}}}}};
const iso=value=>value?new Date(value).toISOString():null;
export function queueState(plan,paused,now,valid=true){
    if(plan.state==='INVALIDATED'||!valid)return {state:'INVALIDATED',reason:'REVISION_INVALIDATED'};
    if(plan.state==='EXPIRED'||(plan.expiresAt&&+new Date(plan.expiresAt)<=+now))return {state:'EXPIRED',reason:'PROMOTION_EXPIRED'};
    if(paused)return {state:'PAUSED',reason:'QUEUE_PAUSED'};
    if(+new Date(plan.dueAt)>+now)return {state:'WAITING',reason:'SCHEDULE_PENDING'};
    if(MANUAL_PLATFORMS.includes(plan.platformId))return {state:'MANUAL_REQUIRED',reason:'MANUAL_PLATFORM'};
    return {state:'DUE',reason:'CONNECTOR_REQUIRED'};
}
function currentApproved(post){
    if(!post?.workspaceOwnerId||post.archivedAt||!approvedStatuses.includes(post.workspaceStatus))return null;
    const rev=post.revisions[0];
    if(!rev?.workspaceJson||rev.approvals.length!==1||rev.approvals[0].decision!=='APPROVED')return null;
    return rev;
}
async function control(db){
    const row=await db.queueControl.findUnique({where:{id:CONTROL_ID}});
    if(!row)throw new AuthError(503,'QUEUE_UNAVAILABLE','Queue database is not ready.');
    return row;
}
const publicControl=c=>({paused:c.paused,version:c.version,lastTickAt:iso(c.lastTickAt),scanInProgress:Boolean(c.scanCursor)});
function effective(row,paused,now){
    const revision=row.target.revision,p=revision.post;
    const valid=Boolean(p.workspaceOwnerId&&!p.archivedAt&&approvedStatuses.includes(p.workspaceStatus)&&p.revisions[0]?.id===row.revisionId);
    return {id:row.targetId,postId:p.id,revisionId:row.revisionId,revisionNumber:revision.revisionNumber,archived:Boolean(p.archivedAt),title:revision.title,platformId:row.platformId,
        ...queueState(row,paused,now,valid),...(row.dispatch?{dispatch:row.dispatch}:{}),storedState:row.state,dueAt:iso(row.dueAt),expiresAt:iso(row.expiresAt),updatedAt:iso(row.updatedAt)};
}
/** Inject clock for deterministic unit tests. All writes share serializable transactions. */
export function createQueue(db,auth,{clock=()=>new Date(),executionEnabled=false}={}){
    async function privileged(tx,claims){
        const user=await auth.current(claims,tx);
        if(!admin(user))throw forbidden();
        return user;
    }
    async function syncPost(tx,postId,{now=clock(),settings,actorId=null}={}){
        const p=await tx.post.findUnique({where:{id:postId},include:postInclude});
        const revision=currentApproved(p);
        if(executionEnabled&&p?.archivedAt)await cancelArchivedPost(tx,postId,actorId);
        // Invalidate every old active plan on edit, resubmit, or archive. Terminal
        // rows remain evidence; they can never be reused for a new revision.
        const invalidated=await tx.queuePlan.updateMany({where:{target:{revision:{postId}},state:{notIn:terminal},
            ...(revision?{revisionId:{not:revision.id}}:{})},data:{state:'INVALIDATED',reason:'REVISION_INVALIDATED'}});
        if(invalidated.count)await audit(tx,actorId,'QUEUE_INVALIDATED','Post',postId,{count:invalidated.count});
        if(!revision)return invalidated.count;
        const c=settings||await control(tx),approval=revision.approvals[0];
        let changes=invalidated.count;
        for(const target of revision.targets){
            const existing=await tx.queuePlan.findUnique({where:{targetId:target.id}});
            if(existing&&terminal.includes(existing.state))continue;
            const plan={targetId:target.id,revisionId:revision.id,platformId:target.platformId,approvalId:approval.id,approvalDecision:'APPROVED',
                dueAt:target.scheduledAt||approval.decidedAt,expiresAt:revision.expiresAt||null};
            const next=queueState(plan,c.paused,now);
            if(!existing){
                await tx.queuePlan.create({data:{...plan,...next}});
                await audit(tx,actorId,'QUEUE_PLANNED','QueuePlan',target.id,{postId,revisionId:revision.id,state:next.state});
                changes++;
            }else if(existing.state!==next.state||existing.reason!==next.reason){
                const result=await tx.queuePlan.updateMany({where:{targetId:target.id,state:existing.state},data:next});
                if(result.count!==1)throw conflict('Queue changed in another session.');
                await audit(tx,actorId,'QUEUE_STATE_CHANGED','QueuePlan',target.id,{from:existing.state,to:next.state});
                changes++;
            }
        }
        return changes;
    }
    async function run(claims=null){
        return transaction(db,async tx=>{
            const user=claims?await privileged(tx,claims):null,c=await control(tx),now=clock();
            // Scan only approved managed content, in bounded persistent pages.
            // Workspace edit/archive invalidation happens in the same write transaction.
            const posts=await tx.post.findMany({where:{workspaceOwnerId:{not:null},archivedAt:null,workspaceStatus:{in:approvedStatuses},
                ...(c.scanCursor?{id:{gt:c.scanCursor}}:{})},orderBy:{id:'asc'},take:BATCH_SIZE,select:{id:true}});
            let changes=0;
            for(const p of posts)changes+=await syncPost(tx,p.id,{now,settings:c,actorId:user?.id||null});
            const nextCursor=posts.length===BATCH_SIZE?posts.at(-1).id:null;
            await tx.queueControl.update({where:{id:CONTROL_ID},data:{scanCursor:nextCursor,lastTickAt:now}});
            if(user)await audit(tx,user.id,'QUEUE_RECONCILED','QueueControl',CONTROL_ID,{scanned:posts.length,changes});
            return {scanned:posts.length,changes,more:Boolean(nextCursor),lastTickAt:iso(now)};
        });
    }
    return {
        syncPost, tick:()=>run(),
        reconcile:claims=>run(claims),
        async list(claims,limit,cursor,scope='all'){
            return transaction(db,async tx=>{
                await privileged(tx,claims);
                const c=await control(tx),now=clock();
                const rows=await tx.queuePlan.findMany({where:{...(cursor?{targetId:{gt:cursor}}:{}),...(scope==='active'?{state:{not:'INVALIDATED'},target:{revision:{post:{archivedAt:null,workspaceOwnerId:{not:null}}}}}:{})},orderBy:{targetId:'asc'},take:limit+1,include:executionEnabled?{...includes,dispatch:{select:{state:true,reason:true,externalPostId:true}}}:includes});
                return {items:rows.slice(0,limit).map(r=>effective(r,c.paused,now)),nextCursor:rows.length>limit?rows[limit-1].targetId:null,
                    control:publicControl(c),serverTime:iso(now),externalPublishingEnabled:executionEnabled};
            });
        },
        async prepareManual(claims,targetId){
            return transaction(db,async tx=>{
                const user=await privileged(tx,claims),now=clock(),c=await control(tx);
                const row=await tx.queuePlan.findUnique({where:{targetId},include:{
                    approval:true,target:{include:{revision:{include:{post:{include:{revisions:currentRevision}},media:{orderBy:{position:'asc'},include:{media:true}}}}}}
                }});
                if(!row||!MANUAL_PLATFORMS.includes(row.platformId))throw new AuthError(404,'MANUAL_TARGET_NOT_FOUND','Manual queue target not found.');
                const preview=effective(row,c.paused,now),revision=row.target.revision;
                if(preview.state!=='MANUAL_REQUIRED'||row.approval?.decision!=='APPROVED'||!revision.workspaceJson)
                    throw conflict('This target is not currently approved, due and available for manual preparation.');
                if(revision.media.some(link=>!link.media.workspaceManaged||link.media.archivedAt))throw conflict('Approved media is unavailable.');
                const caption=row.target.caption??revision.caption;
                await audit(tx,user.id,'QUEUE_MANUAL_PREPARED','QueuePlan',row.targetId,{revisionId:row.revisionId,platformId:row.platformId});
                return {targetId:row.targetId,revisionId:row.revisionId,platformId:row.platformId,title:revision.title,caption,
                    media:revision.media.map(({media})=>({id:media.id,name:media.originalName,type:media.contentType})),preparedAt:iso(now),published:false};
            });
        },
        async setPaused(claims,paused,version){
            return transaction(db,async tx=>{
                const user=await privileged(tx,claims),c=await control(tx);
                if(c.version!==version)throw conflict('Queue control changed. Refresh and try again.');
                if(c.paused===paused)return publicControl(c);
                const changed=await tx.queueControl.updateMany({where:{id:CONTROL_ID,version},data:{paused,version:{increment:1},scanCursor:null}});
                if(changed.count!==1)throw conflict('Queue control changed. Refresh and try again.');
                await audit(tx,user.id,paused?'QUEUE_PAUSED':'QUEUE_RESUMED','QueueControl',CONTROL_ID);
                return publicControl(await control(tx));
            });
        }
    };
}

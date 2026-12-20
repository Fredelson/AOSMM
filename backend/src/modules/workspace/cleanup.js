/** Local archive-only maintenance. Historical revisions and provider receipts are retained. */
import {admin,audit,transaction} from '../auth/service.js';
import {conflict,forbidden} from './validation.js';

const managed={workspaceOwnerId:{not:null}};
const activePosts={...managed,archivedAt:null};
const managedTarget={target:{revision:{post:managed}}};
const activeMedia={workspaceManaged:true,archivedAt:null};
const removableMedia={...activeMedia,revisions:{none:{revision:{post:{archivedAt:null}}}}};

// Called in the same serializable transaction as archival and queue invalidation.
// Never attempt to revoke an already claimed or completed external publication.
export async function cancelArchivedPost(tx,postId,actorId){
    const queuePlan={target:{revision:{postId}}};
    const sending=await tx.publicationDispatch.findFirst({where:{state:'SENDING',queuePlan},select:{targetId:true}});
    if(sending)throw conflict('Publication is in progress. Refresh before removing this post.');
    const result=await tx.publicationDispatch.updateMany({where:{state:'ARMED',queuePlan},data:{
        state:'CANCELLED',reason:'POST_ARCHIVED',version:{increment:1}}});
    if(result.count)await audit(tx,actorId,'PUBLICATION_CANCELLED','Post',postId,{count:result.count,reason:'POST_ARCHIVED'});
    return result.count;
}

async function counts(tx){
    return {
        posts:await tx.post.count({where:activePosts}),
        media:await tx.mediaAsset.count({where:activeMedia}),
        queuePlans:await tx.queuePlan.count({where:{...managedTarget,state:{notIn:['INVALIDATED','EXPIRED']}}}),
        pendingPublications:await tx.publicationDispatch.count({where:{state:'ARMED',queuePlan:managedTarget}}),
        sending:await tx.publicationDispatch.count({where:{state:'SENDING',queuePlan:managedTarget}}),
        uncertain:await tx.publicationDispatch.count({where:{state:'UNCERTAIN',queuePlan:managedTarget}}),
        publishedReceipts:await tx.publicationDispatch.count({where:{state:'PUBLISHED',queuePlan:managedTarget}})
    };
}
export async function workspaceCleanup(db,auth,claims,{apply=false}={}){
    return transaction(db,async tx=>{
        const user=await auth.current(claims,tx);
        if(!admin(user))throw forbidden();
        const before=await counts(tx);
        if(!apply)return {before};
        if(before.sending)throw conflict('A publication is in progress or has an unresolved durable claim. Resolve it before resetting.');
        const now=new Date();
        const cancelled=await tx.publicationDispatch.updateMany({where:{state:'ARMED',queuePlan:managedTarget},
            data:{state:'CANCELLED',reason:'WORKSPACE_RESET',version:{increment:1}}});
        const invalidated=await tx.queuePlan.updateMany({where:{...managedTarget,state:{notIn:['INVALIDATED','EXPIRED']}},
            data:{state:'INVALIDATED',reason:'REVISION_INVALIDATED'}});
        const posts=await tx.post.updateMany({where:activePosts,data:{archivedAt:now,workspaceVersion:{increment:1}}});
        // This deliberately leaves any asset referenced by non-archived, unmanaged records alone.
        const media=await tx.mediaAsset.updateMany({where:removableMedia,data:{archivedAt:now,workspaceVersion:{increment:1}}});
        const after=await counts(tx);
        const removed={posts:posts.count,media:media.count,queuePlans:invalidated.count,pendingPublications:cancelled.count};
        if(after.posts||after.pendingPublications||after.queuePlans||after.publishedReceipts!==before.publishedReceipts||after.uncertain!==before.uncertain)
            throw conflict('Workspace reset verification failed. No archival was committed.');
        await audit(tx,user.id,'WORKSPACE_CONTENT_ARCHIVED','Workspace','global',{before,after,removed});
        return {before,removed,after};
    });
}

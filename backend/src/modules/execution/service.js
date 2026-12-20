/** Publication authorization and one-shot dispatch ledger.
 * Every provider attempt is preceded by a durable SENDING commit. A crash,
 * timeout, lost response or failed SQL outcome is never automatically replayed.
 * Final guard holds serializable SQL read locks for the bounded network write.
 * Never use the retrying transaction helper around a provider write. */
import {admin,audit,transaction,AuthError,forbidden} from '../auth/service.js';
import {createVault} from '../social/vault.js';
import {createProvider} from '../social/provider.js';
import {createPublisher,directMode,verifiedPhoto,UnpublishedContainerError,VideoOutcomeUnknown} from './provider.js';
import {createCloudinary,hostedMode,videoMode,CloudinaryGuardError} from './cloudinary.js';
import {verifiedVideo} from './video.js';
const conflict=message=>new AuthError(409,'EXECUTION_CONFLICT',message);
const missing=()=>new AuthError(404,'EXECUTION_NOT_FOUND','Queue target not found.');
const validStates=['approved','scheduled'];
const immutable=['SENDING','UNCERTAIN','PUBLISHED','MANUAL','MANUAL_RECORDED'];
const currentRevision={take:1,orderBy:{revisionNumber:'desc'},select:{id:true}};
const include={approval:true,target:{include:{revision:{include:{post:{include:{revisions:currentRevision}},media:{orderBy:{position:'asc'},include:{media:true}}}}}}};
const publicRow=row=>row?{state:row.state,version:row.version,reason:row.reason,accountId:row.accountId,externalPostId:row.externalPostId,updatedAt:row.updatedAt}:null;
function ready(plan,control,now,due=false){
    if(!plan)return 'TARGET_MISSING';
    if(!control)return 'QUEUE_UNAVAILABLE';
    const revision=plan.target.revision,post=revision.post;
    if(!post.workspaceOwnerId||post.archivedAt||!validStates.includes(post.workspaceStatus)||post.revisions[0]?.id!==plan.revisionId||plan.state==='INVALIDATED'||plan.approval?.decision!=='APPROVED'||!revision.workspaceJson)return 'APPROVAL_INVALIDATED';
    if(plan.state==='EXPIRED'||(plan.expiresAt&&+new Date(plan.expiresAt)<=+now))return 'PROMOTION_EXPIRED';
    if(control?.paused)return 'QUEUE_PAUSED';
    if(due&&+new Date(plan.dueAt)>+now)return 'NOT_DUE';
    if(revision.media.some(link=>!link.media.workspaceManaged||link.media.archivedAt))return 'MEDIA_UNAVAILABLE';
    return null;
}
export function createExecution(db,auth,storage,key,{clock=()=>new Date(),verify=createProvider(),publish=createPublisher(),cloudinary=createCloudinary(),validateVideo=verifiedVideo}={}){
    const vault=createVault(key);
    const content=plan=>{const revision=plan.target.revision,media=revision.media.map(x=>x.media),caption=plan.target.caption??revision.caption;return {revision,media,caption,mode:directMode(plan.platformId,revision,media,caption,Boolean(cloudinary))};};
    async function privileged(tx,claims){const user=await auth.current(claims,tx);if(!admin(user))throw forbidden();return user;}
    const plan=(tx,id)=>tx.queuePlan.findUnique({where:{targetId:id},include});
    const row=(tx,id)=>tx.publicationDispatch.findUnique({where:{targetId:id}});
    const control=tx=>tx.queueControl.findUnique({where:{id:'global'}});
    const connection=(tx,p)=>['facebook','instagram','threads'].includes(p)?tx.socialConnection.findUnique({where:{platformId:p}}):null;
    const checkVersion=(existing,version)=>{if((existing?.version??0)!==version)throw conflict('Publication state changed. Refresh and try again.');};
    async function write(tx,id,existing,data,action,actor){
        let updated;
        if(existing){
            const result=await tx.publicationDispatch.updateMany({where:{targetId:id,version:existing.version},data:{...data,version:{increment:1}}});
            if(result.count!==1)throw conflict('Publication state changed.');
            updated=await row(tx,id);
        }else updated=await tx.publicationDispatch.create({data:{targetId:id,...data}});
        await audit(tx,actor,action,'PublicationDispatch',id,{state:updated.state,reason:updated.reason});
        return updated;
    }
    function publicDetails(p,c,dispatch,guard){
        const {revision,media,caption,mode}=content(p);
        return {targetId:p.targetId,platformId:p.platformId,title:revision.title,caption,dueAt:p.dueAt,expiresAt:p.expiresAt,
            manualDue:+new Date(p.dueAt)<=+clock(),media:media.map(m=>({id:m.id,name:m.originalName,type:m.contentType})),mode,guard,dispatch:publicRow(dispatch),
            connection:c?{accountId:c.externalAccountId,displayName:c.displayName,version:c.version,status:c.status}:null};
    }
    // A prior external attempt or claimed manual handoff on this post/platform
    // is not silently released by editing the post. Duplicate as a new post to publish intentionally again.
    async function priorAttempt(tx,postId,platformId,targetId){
        return Boolean(await tx.publicationDispatch.findFirst({where:{state:{in:immutable},queuePlan:{
            targetId:{not:targetId},platformId,target:{revision:{postId}}}},select:{targetId:true}}));
    }
    // Preview only; no credential decryption, writes, network calls or dispatch.
    async function approvalPreview(tx,post){
        const revision=post.revisions[0],media=revision.media.map(x=>x.media),results=[];
        for(const target of revision.targets){
            const caption=target.caption??revision.caption,mode=directMode(target.platformId,revision,media,caption,Boolean(cloudinary));
            const base={postId:post.id,targetId:target.id,platformId:target.platformId,caption};
            if(await priorAttempt(tx,post.id,target.platformId,target.id)){
                results.push({...base,availability:'PREVIOUS_ATTEMPT'});continue;
            }
            if(!mode){results.push({...base,availability:'MANUAL'});continue;}
            const c=await connection(tx,target.platformId);
            if(c?.status!=='VERIFIED'||!/^\d{1,32}$/.test(c.externalAccountId||'')){
                results.push({...base,availability:'NOT_CONNECTED'});continue;
            }
            results.push({...base,availability:'AUTOMATIC',mode,accountId:c.externalAccountId,displayName:c.displayName,
                connectionVersion:c.version});
        }
        return results;
    }
    // Called exclusively inside the same transaction as the new approval and queue plan.
    // Neither the scanner nor a reconnect may create these authorizations.
    async function armApproved(tx,target,approvalId,user){
        const p=await plan(tx,target.targetId),c=p&&await connection(tx,p.platformId),dispatch=await row(tx,target.targetId);
        const guard=ready(p,await control(tx),clock());
        if(!p||p.approvalId!==approvalId||p.approval?.reviewerId!==user.id||(guard&&guard!=='QUEUE_PAUSED')||dispatch||
            !content(p).mode||p.platformId!==target.platformId||c?.status!=='VERIFIED'||
            c.version!==target.connectionVersion||c.externalAccountId!==target.accountId||
            await priorAttempt(tx,p.target.revision.post.id,p.platformId,p.targetId))
            throw conflict('Publication destination or approval changed. Review the post again.');
        return write(tx,p.targetId,null,{actorId:user.id,accountId:c.externalAccountId,connectionVersion:c.version,state:'ARMED',
            reason:'APPROVAL_AUTHORIZED',externalPostId:null},'PUBLICATION_AUTHORIZED',user.id);
    }
    async function lookup(tx,id){
        const p=await plan(tx,id);if(!p)throw missing();
        const c=await connection(tx,p.platformId),dispatch=await row(tx,id);
        let guard=ready(p,await control(tx),clock());
        if(!guard&&!immutable.includes(dispatch?.state)&&await priorAttempt(tx,p.target.revision.post.id,p.platformId,p.targetId))guard='PREVIOUS_PUBLICATION_ATTEMPT';
        return {p,c,dispatch,guard};
    }
    async function get(claims,id){return transaction(db,async tx=>{await privileged(tx,claims);const {p,c,dispatch,guard}=await lookup(tx,id);return publicDetails(p,c,dispatch,guard);});}
    async function arm(claims,id,{version,connectionVersion,expectedAccountId}){
        return transaction(db,async tx=>{
            const user=await privileged(tx,claims),{p,c,dispatch,guard}=await lookup(tx,id);checkVersion(dispatch,version);
            if(guard||immutable.includes(dispatch?.state)||dispatch?.state==='ARMED')throw conflict('Target cannot be authorized in its current state.');
            if(!content(p).mode||c?.status!=='VERIFIED'||c.version!==connectionVersion||c.externalAccountId!==expectedAccountId)throw conflict('Select a supported post and a current verified destination.');
            const saved=await write(tx,id,dispatch,{actorId:user.id,accountId:c.externalAccountId,connectionVersion:c.version,state:'ARMED',reason:'ADMIN_AUTHORIZED',externalPostId:null},'PUBLICATION_AUTHORIZED',user.id);
            return publicDetails(p,c,saved,guard);
        });
    }
    async function cancel(claims,id,version){
        return transaction(db,async tx=>{
            const user=await privileged(tx,claims),{p,c,dispatch,guard}=await lookup(tx,id);checkVersion(dispatch,version);
            if(dispatch?.state!=='ARMED')throw conflict('Only a not-yet-claimed authorization can be cancelled.');
            const saved=await write(tx,id,dispatch,{state:'CANCELLED',reason:'ADMIN_CANCELLED'},'PUBLICATION_CANCELLED',user.id);
            return publicDetails(p,c,saved,guard);
        });
    }
    async function manual(claims,id,version){
        return transaction(db,async tx=>{
            const user=await privileged(tx,claims),{p,c,dispatch}=await lookup(tx,id);checkVersion(dispatch,version);
            const guard=ready(p,await control(tx),clock(),true)||((await priorAttempt(tx,p.target.revision.post.id,p.platformId,p.targetId))?'PREVIOUS_PUBLICATION_ATTEMPT':null);
            if(guard||dispatch?.state==='ARMED'||(immutable.includes(dispatch?.state)&&dispatch.state!=='MANUAL'))throw conflict('Manual handoff requires an approved, due target with no external attempt.');
            const saved=dispatch?.state==='MANUAL'?dispatch:await write(tx,id,dispatch,{actorId:user.id,accountId:null,connectionVersion:null,state:'MANUAL',reason:'MANUAL_HANDOFF',externalPostId:null},'PUBLICATION_MANUAL_HANDOFF',user.id);
            return publicDetails(p,c,saved,guard);
        });
    }
    async function recordManual(claims,id,{version,reference}){
        return transaction(db,async tx=>{
            const user=await privileged(tx,claims),{p,c,dispatch,guard}=await lookup(tx,id);checkVersion(dispatch,version);
            if(dispatch?.state!=='MANUAL')throw conflict('Prepare the manual handoff first.');
            const saved=await write(tx,id,dispatch,{state:'MANUAL_RECORDED',reason:'ADMIN_REPORTED_NOT_VERIFIED',externalPostId:reference},'PUBLICATION_MANUAL_RECORDED',user.id);
            return publicDetails(p,c,saved,guard);
        });
    }
    // Check the authorizing administrator is still active; logging out does not cancel scheduled work.
    async function eligible(tx,dispatch,p,c,now){
        const guard=ready(p,await control(tx),now,true);if(guard)return guard;
        if(c?.status!=='VERIFIED'||c.externalAccountId!==dispatch.accountId||c.version!==dispatch.connectionVersion)return 'CONNECTION_CHANGED';
        const actor=await tx.user.findUnique({where:{id:dispatch.actorId},select:{enabled:true,mustChangePassword:true,roles:{select:{roleId:true}}}});
        if(!actor?.enabled||actor.mustChangePassword||!admin(actor))return 'ADMIN_DISABLED';
        if(!content(p).mode)return 'UNSUPPORTED_CONTENT';
        if(await priorAttempt(tx,p.target.revision.post.id,p.platformId,p.targetId))return 'PREVIOUS_PUBLICATION_ATTEMPT';
        return null;
    }
    async function process(id){
        // Claim once, atomically. Before claiming, blocked/paused targets cause no external effect.
        const claimed=await transaction(db,async tx=>{
            const dispatch=await row(tx,id);if(dispatch?.state!=='ARMED')return false;
            const p=await plan(tx,id),c=p&&await connection(tx,p.platformId),reason=await eligible(tx,dispatch,p,c,clock());
            if(['QUEUE_PAUSED','NOT_DUE'].includes(reason))return false;
            if(reason){await write(tx,id,dispatch,{state:'BLOCKED',reason},'PUBLICATION_BLOCKED',null);return false;}
            await write(tx,id,dispatch,{state:'SENDING',reason:'DURABLE_CLAIM'},'PUBLICATION_CLAIMED',null);return true;
        });
        if(!claimed)return;
        let called=false,hosted=null,confirmed=false,preparationOnly=false;
        try{
            // No retries. Serializable guard ensures concurrent queue/approval/credential
            // mutations cannot commit between final guard and network invocation.
            await db.$transaction(async tx=>{
                const dispatch=await row(tx,id);if(dispatch?.state!=='SENDING')return;
                const p=await plan(tx,id),c=p&&await connection(tx,p.platformId);
                let reason=await eligible(tx,dispatch,p,c,clock()),token,photo;
                const details=p&&content(p);
                if(!reason){
                    try{
                        token=vault.open(p.platformId,c.externalAccountId,c.encryptedToken);
                        const identity=await verify(p.platformId,token,c.externalAccountId);
                        if(identity.externalAccountId!==c.externalAccountId)reason='IDENTITY_CHANGED';
                    }catch{reason='IDENTITY_CHECK_FAILED';}
                }
                if(!reason&&videoMode(details.mode)){
                    try{photo=await validateVideo(storage,details.media[0]);}catch{reason='VIDEO_VALIDATION_FAILED';}
                }else if(!reason&&(['FACEBOOK_PHOTO','FACEBOOK_PHOTO_STORY'].includes(details.mode)||hostedMode(details.mode))){
                    try{photo=await verifiedPhoto(storage,details.media[0]);}catch{reason='MEDIA_INTEGRITY_FAILED';}
                }
                if(!reason&&hostedMode(details.mode)){
                    try{hosted=await cloudinary.upload(photo,'aosmm-'+id.toLowerCase()+'-'+dispatch.version,details.mode);}
                    catch(error){reason=error instanceof CloudinaryGuardError?error.reason:'CLOUDINARY_PREPARATION_FAILED';}
                }
                if(!reason)reason=ready(p,await control(tx),clock(),true);
                if(reason){await write(tx,id,dispatch,{state:'BLOCKED',reason},'PUBLICATION_BLOCKED',null);return;}
                called=true;
                let external;
                try{external=await publish({mode:details.mode,accountId:c.externalAccountId,token,caption:details.caption,photo,hosted,beforeVisible:async()=>{
                    const guard=ready(p,await control(tx),clock(),true);
                    if(guard)throw new UnpublishedContainerError('Publication guard changed',guard);
                }});}
                catch(error){
                    if(error instanceof UnpublishedContainerError){preparationOnly=true;await write(tx,id,dispatch,{state:'BLOCKED',reason:error.guard||'MEDIA_CONTAINER_NOT_READY'},'PUBLICATION_BLOCKED',null);return;}
                    await write(tx,id,dispatch,{state:'UNCERTAIN',reason:'PROVIDER_NOT_CONFIRMED',...(error instanceof VideoOutcomeUnknown&&/^\d{1,64}$/.test(error.reference)?{externalPostId:error.reference}:{})},'PUBLICATION_UNCERTAIN',null);return;
                }
                if(typeof external!=='string'||!/^\d{1,64}(?:_\d{1,64})?$/.test(external)){
                    await write(tx,id,dispatch,{state:'UNCERTAIN',reason:'PROVIDER_NOT_CONFIRMED'},'PUBLICATION_UNCERTAIN',null);return;
                }
                await write(tx,id,dispatch,{state:'PUBLISHED',reason:'PROVIDER_CONFIRMED',externalPostId:external},'PUBLICATION_CONFIRMED',null);
                confirmed=true;
            },{isolationLevel:'Serializable',maxWait:5000,timeout:120000});
        }catch{
            confirmed=false;
            // If commit failed after the provider request, the durable claim is
            // still present. Never send again, even when uncertain about commit.
            await transaction(db,async tx=>{
                const d=await row(tx,id);if(d?.state==='SENDING')await write(tx,id,d,{state:'UNCERTAIN',reason:called?'SQL_OUTCOME_UNCERTAIN':'CLAIM_INTERRUPTED'},'PUBLICATION_UNCERTAIN',null);
            });
        }finally{
            // Never delete media after an ambiguous visible publication. Keep the public
            // asset for provider reconciliation; a failed cleanup must not retry a post.
            if(hosted&&(confirmed||!called||preparationOnly)){
                try{await cloudinary.destroy(hosted.publicId,hosted.resourceType);}
                catch{
                    try{await transaction(db,async tx=>audit(tx,null,'PUBLICATION_MEDIA_CLEANUP_FAILED','PublicationDispatch',id,{reason:'CLOUDINARY_CLEANUP_FAILED'}));}
                    catch{ /* preserve the dispatch result even if cleanup audit is unavailable */ }
                }
            }
        }
    }
    async function tick(){
        const c=await control(db);if(!c||c.paused)return;
        const rows=await db.publicationDispatch.findMany({where:{state:'ARMED',queuePlan:{dueAt:{lte:clock()}}},orderBy:{updatedAt:'asc'},take:5,select:{targetId:true}});
        for(const d of rows)await process(d.targetId);
    }
    return {get,arm,cancel,manual,recordManual,tick,approvalPreview,armApproved};
}

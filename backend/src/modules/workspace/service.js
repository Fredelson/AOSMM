/** SQL-backed workspace. All changes are transactional, audited, and version-checked.
 * Only append-only normalized revisions and administrator decisions can authorize future publishing.
 */
import {createHash,randomUUID} from 'node:crypto';
import {admin,audit,transaction} from '../auth/service.js';
import {fields,parse,validateContent,scheduled,scheduleInstant,conflict,forbidden,invalid,notFound} from './validation.js';

const revisionInclude={media:{orderBy:{position:'asc'},include:{media:true}},targets:{include:{queuePlans:{select:{dueAt:true,dispatch:{select:{state:true,externalPostId:true}}}}}}};
const postInclude={revisions:{orderBy:{revisionNumber:'desc'},take:1,include:revisionInclude}};
const date=x=>x?new Date(x).toISOString():null;
const stableId=key=>{
    const b=createHash('sha256').update('aosmm-step19:'+key).digest().subarray(0,16);
    b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;
    const h=b.toString('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
};
const mayEdit=(user,owner)=>admin(user)||owner===user.id;
const json=(v,fallback)=>v?JSON.parse(v):fallback;
export function mediaView(row,user){
    return {id:row.id,name:row.originalName,type:row.contentType,size:Number(row.sizeBytes),
        lastModified:Number(row.sourceLastModified??+new Date(row.createdAt)),uploadedAt:date(row.createdAt),
        displayName:row.displayName||row.originalName,sha256:row.sha256,version:row.workspaceVersion,
        ownerId:row.uploadedById,canEdit:mayEdit(user,row.uploadedById)};
}
// Presentation-only summary of the latest revision. No change to workflow status,
// authorization, dispatch, or database records. A manual report is not an API receipt.
export function publicationDisplayStatus(workflowStatus, targets){
    const states=(targets||[]).map(target=>{
        const dispatch=target.queuePlans?.[0]?.dispatch;
        if(dispatch?.state==='PUBLISHED')return dispatch.externalPostId?'PUBLISHED':'UNCERTAIN';
        return dispatch?.state;
    });
    if(!states.length)return workflowStatus;
    const confirmed=states.filter(state=>state==='PUBLISHED').length;
    if(confirmed===states.length)return 'published';
    if(confirmed)return 'partiallyPublished';
    if(states.every(state=>state==='MANUAL_RECORDED'))return 'manualPublished';
    if(states.includes('UNCERTAIN'))return 'publicationUncertain';
    if(states.includes('SENDING'))return 'publishing';
    if(states.includes('MANUAL_RECORDED'))return 'partiallyManual';
    if(states.includes('BLOCKED'))return 'publicationBlocked';
    return workflowStatus;
}
function view(post,user){
    const r=post.revisions[0];
    if(!r?.workspaceJson)throw new Error('Managed revision missing workspace metadata.');
    const v=json(r.workspaceJson,{});
    const dueTimes=(r.targets||[]).flatMap(t=>(t.queuePlans||[]).map(q=>+new Date(q.dueAt))).filter(Number.isFinite);
    const {mediaIds:unused,...values}=v;
    void unused;
    return {id:post.id,ownerId:post.workspaceOwnerId,canEdit:mayEdit(user,post.workspaceOwnerId),
        status:post.workspaceStatus,displayStatus:publicationDisplayStatus(post.workspaceStatus,r.targets),version:post.workspaceVersion,revisionId:r.id,revisionNumber:r.revisionNumber,
        createdAt:date(post.createdAt),updatedAt:date(post.updatedAt),
        scheduledAt:scheduled(v)===null?null:new Date(scheduled(v)).toISOString(),
        publicationDueAt:dueTimes.length?new Date(Math.min(...dueTimes)).toISOString():null,
        values:{...values,media:r.media.map(x=>mediaView(x.media,user))},
        approvalHistory:json(post.workspaceHistoryJson,[]),legacy:json(post.workspaceLegacyJson,null),
        repeatOf:post.workspaceSourceKey?.startsWith('repeat:')?post.workspaceSourceKey.split(':')[1]:undefined};
}
async function loadPost(db,id){
    const p=await db.post.findUnique({where:{id},include:postInclude});
    if(!p?.workspaceOwnerId||p.archivedAt)throw notFound();
    return p;
}
async function checkedPost(db,user,item,adminOnly=false){
    const p=await loadPost(db,item.id);
    if(adminOnly?!admin(user):!mayEdit(user,p.workspaceOwnerId))throw forbidden();
    if(p.workspaceVersion!==item.version)throw conflict('Post changed in another session. Refresh and try again.');
    return p;
}
function oldFields(post){return parse(fields,json(post.revisions[0].workspaceJson,{}));}
async function validate(db,v,complete){
    const media=v.mediaIds.length?await db.mediaAsset.findMany({where:{id:{in:v.mediaIds},workspaceManaged:true,archivedAt:null}}):[];
    validateContent(v,media,complete);
    return v;
}
async function revision(db,postId,authorId,number,v){
    const r=await db.postRevision.create({data:{id:randomUUID(),postId,authorId,revisionNumber:number,title:v.title,
        caption:v.caption,contentType:v.contentType,campaign:v.campaign||null,
        expiresAt:v.expiresOn?new Date(scheduleInstant(v.expiresOn,'23:59')+59999):null,workspaceJson:JSON.stringify(v)}});
    if(v.mediaIds.length)await db.revisionMedia.createMany({data:v.mediaIds.map((mediaId,position)=>({revisionId:r.id,mediaId,position}))});
    if(v.platforms.length)await db.postTarget.createMany({data:v.platforms.map(platformId=>({id:randomUUID(),revisionId:r.id,platformId,caption:v.platformCaptions[platformId]||null,scheduledAt:scheduled(v)===null?null:new Date(scheduled(v))}))});
    return r;
}
const event=(action,from,to,actorId,reason='',approvalId)=>({action,at:new Date().toISOString(),from,to,actorId,reason,...(approvalId?{approvalId}:{})});
async function saveStatus(db,p,data,historyEvent){
    const history=json(p.workspaceHistoryJson,[]);
    if(historyEvent)history.push(historyEvent);
    const result=await db.post.updateMany({where:{id:p.id,workspaceVersion:p.workspaceVersion,archivedAt:null},data:{
        ...data,workspaceVersion:{increment:1},workspaceHistoryJson:JSON.stringify(history)}});
    if(result.count!==1)throw conflict('Post changed in another session.');
}
async function createPost(db,user,id,v,status,sourceKey=null,legacy=null){
    await validate(db,v,status==='pendingApproval');
    const history=status==='pendingApproval'?[event('submit','draft',status,user.id)]:[];
    await db.post.create({data:{id,workspaceOwnerId:user.id,workspaceStatus:status,workspaceVersion:1,
        workspaceHistoryJson:JSON.stringify(history),workspaceSourceKey:sourceKey,workspaceLegacyJson:legacy?JSON.stringify(legacy):null}});
    await revision(db,id,user.id,1,v);
    await audit(db,user.id,legacy?'BROWSER_POST_IMPORTED':'POST_CREATED','Post',id,{status});
    return view(await loadPost(db,id),user);
}
function page(rows,limit,map){return {items:rows.slice(0,limit).map(map),nextCursor:rows.length>limit?rows[limit-1].id:null};}
export function createWorkspace(db,auth,storage,queue=null,execution=null){
    async function approvalTargets(tx,user,items){
        if(!admin(user))throw forbidden();
        const results=[];
        for(const item of items){
            const p=await checkedPost(tx,user,item,true);
            if(p.workspaceStatus!=='pendingApproval')throw conflict('Only pending posts can be reviewed.');
            if(execution)results.push(...await execution.approvalPreview(tx,p));
            else results.push(...p.revisions[0].targets.map(t=>({postId:p.id,targetId:t.id,platformId:t.platformId,caption:t.caption??p.revisions[0].caption,availability:'MANUAL'})));
        }
        return results;
    }
    function checkReviewed(destinations,targets){
        const automatic=targets.filter(t=>t.availability==='AUTOMATIC');
        const reviewed=new Map(destinations.map(t=>[t.targetId,t]));
        if(automatic.length!==destinations.length||reviewed.size!==destinations.length||
            automatic.some(t=>{const d=reviewed.get(t.targetId);return !d||d.accountId!==t.accountId||d.connectionVersion!==t.connectionVersion;}))
            throw conflict('Publishing destinations changed. Close and reopen approval to review the current accounts.');
        return automatic;
    }
    async function write(claims,fn){return transaction(db,async tx=>fn(tx,await auth.current(claims,tx)));}
    return {
        async previewApproval(claims,items){return write(claims,async(tx,user)=>({targets:await approvalTargets(tx,user,items)}));},
        async mediaList(claims,limit,cursor){
            const rows=await db.mediaAsset.findMany({where:{workspaceManaged:true,archivedAt:null,...(cursor?{id:{gt:cursor}}:{})},orderBy:{id:'asc'},take:limit+1});
            return page(rows,limit,r=>mediaView(r,claims.user));
        },
        async upload(claims,stream,metadata){
            const blob=await storage.ingest(stream,metadata);
            return write(claims,async(tx,user)=>{
                let row=await tx.mediaAsset.findUnique({where:{storageKey:blob.key}});
                if(row){
                    if(!row.workspaceManaged||row.sha256!==blob.sha||Number(row.sizeBytes)!==blob.bytes)throw conflict('Storage identity conflict.');
                    if(row.archivedAt){
                        if(!mayEdit(user,row.uploadedById))throw conflict('Matching file is archived. Ask its owner or an administrator to restore it.');
                        row=await tx.mediaAsset.update({where:{id:row.id},data:{archivedAt:null,workspaceVersion:{increment:1}}});
                        await audit(tx,user.id,'MEDIA_RESTORED','MediaAsset',row.id);
                    }
                    return {record:mediaView(row,user),duplicate:true};
                }
                row=await tx.mediaAsset.create({data:{id:randomUUID(),uploadedById:user.id,originalName:metadata.name,storageKey:blob.key,
                    contentType:metadata.type,sizeBytes:BigInt(blob.bytes),sha256:blob.sha,workspaceManaged:true,workspaceVersion:1,
                    displayName:metadata.displayName||null,sourceLastModified:BigInt(metadata.lastModified)}});
                await audit(tx,user.id,'MEDIA_UPLOADED','MediaAsset',row.id,{bytes:blob.bytes});
                return {record:mediaView(row,user),duplicate:false};
            });
        },
        async download(_claims,id){
            const row=await db.mediaAsset.findUnique({where:{id}});
            if(!row?.workspaceManaged||row.archivedAt)throw notFound();
            const file=await storage.open(row);
            return {...file,type:row.contentType,name:row.originalName};
        },
        async mediaEdit(claims,items,name){
            return write(claims,async(tx,user)=>{
                let removed=0,protectedCount=0;
                for(const item of items){
                    const row=await tx.mediaAsset.findUnique({where:{id:item.id}});
                    if(!row?.workspaceManaged||row.archivedAt)throw notFound();
                    if(!mayEdit(user,row.uploadedById))throw forbidden();
                    if(row.workspaceVersion!==item.version)throw conflict('Media changed; refresh and retry.');
                    if(name===undefined){
                        // Retain media referenced by any revision of a non-archived post.
                        const used=await tx.revisionMedia.findFirst({where:{mediaId:row.id,revision:{post:{archivedAt:null}}}});
                        if(used){protectedCount++;continue;}
                    }
                    const changed=await tx.mediaAsset.updateMany({where:{id:row.id,workspaceVersion:row.workspaceVersion,archivedAt:null},data:{
                        ...(name===undefined?{archivedAt:new Date()}:{displayName:name}),workspaceVersion:{increment:1}}});
                    if(changed.count!==1)throw conflict('Media changed; refresh and retry.');
                    await audit(tx,user.id,name===undefined?'MEDIA_ARCHIVED':'MEDIA_RENAMED','MediaAsset',row.id);
                    removed++;
                }
                return {changed:removed,protected:protectedCount};
            });
        },
        async postsList(claims,limit,cursor){
            const rows=await db.post.findMany({where:{workspaceOwnerId:{not:null},archivedAt:null,...(cursor?{id:{gt:cursor}}:{})},include:postInclude,orderBy:{id:'asc'},take:limit+1});
            return page(rows,limit,p=>view(p,claims.user));
        },
        async create(claims,input){
            return write(claims,async(tx,user)=>{
                if(input.legacy&&!admin(user))throw forbidden();
                // Source identifier is retained, not treated as a trusted historical approval.
                const key=input.legacy?'import:'+input.legacy.sourceId:null;
                const id=key?stableId(key):input.id;
                const old=await tx.post.findUnique({where:{id},include:postInclude});
                if(old){
                    if(key&&old.workspaceSourceKey===key&&old.workspaceOwnerId){return {...(old.archivedAt?{id:old.id,archived:true}:view(old,user)),alreadyImported:true};}
                    throw conflict('Post identifier already exists.');
                }
                return createPost(tx,user,id,input.values,input.legacy?'draft':input.status,key,input.legacy||null);
            });
        },
        async updateDraft(claims,item,v,status){
            return write(claims,async(tx,user)=>{
                const p=await checkedPost(tx,user,item);
                if(p.workspaceStatus!=='draft')throw conflict('Only drafts may be saved from the wizard.');
                await validate(tx,v,status==='pendingApproval');
                await revision(tx,p.id,user.id,p.revisions[0].revisionNumber+1,v);
                await saveStatus(tx,p,{workspaceStatus:status},event(status==='pendingApproval'?'submit':'edit','draft',status,user.id));
                await audit(tx,user.id,'POST_UPDATED','Post',p.id,{status});
                return view(await loadPost(tx,p.id),user);
            });
        },
        async actions(claims,input){
            return write(claims,async(tx,user)=>{
                const review=['approve','reject'].includes(input.action);
                if(review&&!admin(user))throw forbidden();
                // New production approvals must acknowledge the displayed exact account/version bindings.
                // Legacy diagnostic instances without an execution service remain planning-only.
                let approvedTargets=[];
                if(input.action==='approve'&&execution){
                    if(!input.destinations)throw conflict('Review publishing destinations before approving.');
                    approvedTargets=checkReviewed(input.destinations,await approvalTargets(tx,user,input.items));
                }
                const results=[];
                for(const item of input.items){
                    const p=await checkedPost(tx,user,item,review),status=p.workspaceStatus,r=p.revisions[0];
                    let v=oldFields(p),next,changed=false,reason='',approvalId;
                    if(input.action==='delete'){
                        await saveStatus(tx,p,{archivedAt:new Date()},event('delete',status,'archived',user.id));
                        if(queue)await queue.syncPost(tx,p.id,{actorId:user.id});
                        await audit(tx,user.id,'POST_ARCHIVED','Post',p.id);results.push({id:p.id,archived:true});continue;
                    }
                    if(review){
                        if(status!=='pendingApproval')throw conflict('Only pending posts can be reviewed.');
                        if(await tx.approvalDecision.findFirst({where:{revisionId:r.id}}))throw conflict('Revision already reviewed.');
                        if(input.action==='approve'){await validate(tx,v,true);for(const asset of r.media)await storage.open(asset.media);next=scheduled(v)===null?'approved':'scheduled';}
                        else{next='rejected';reason=input.reason;}
                        const decision=await tx.approvalDecision.create({data:{id:randomUUID(),revisionId:r.id,reviewerId:user.id,decision:input.action==='approve'?'APPROVED':'REJECTED',notes:reason||null}});
                        approvalId=decision.id;
                    }else if(input.action==='submit'){
                        if(!['draft','rejected'].includes(status))throw conflict('Only a draft or rejected post can be submitted.');
                        next='pendingApproval';changed=true;await validate(tx,v,true);
                    }else if(input.action==='edit'){
                        v=parse(fields,{...v,...input.values});next=status==='draft'?'draft':'pendingApproval';changed=true;await validate(tx,v,next!=='draft');
                    }else if(input.action==='reschedule'||input.action==='bulkSchedule'){
                        const slot=input.action==='reschedule'?input.slot:input.slots[p.id];
                        if(!slot)throw invalid('A schedule is required for each selected post.');
                        v=parse(fields,{...v,scheduleMode:'later',scheduleDate:slot.scheduleDate,scheduleTime:slot.scheduleTime});
                        if(scheduled(v)===null||scheduled(v)<=Date.now())throw invalid('Choose a future Dubai schedule.');
                        if(v.expiresOn&&v.scheduleDate>v.expiresOn)throw invalid('Schedule exceeds promotion expiry.');
                        next=status==='draft'?'draft':'pendingApproval';changed=true;await validate(tx,v,true);
                    }else throw invalid('Unsupported action.');
                    if(changed)await revision(tx,p.id,user.id,r.revisionNumber+1,v);
                    await saveStatus(tx,p,{workspaceStatus:next},event(input.action,status,next,user.id,reason,approvalId));
                    if(queue&&(['approved','scheduled'].includes(status)||['approved','scheduled'].includes(next)))await queue.syncPost(tx,p.id,{actorId:user.id});
                    if(input.action==='approve'&&execution){
                        if(!queue)throw conflict('Publishing queue is not available.');
                        for(const target of approvedTargets.filter(t=>t.postId===p.id))
                            await execution.armApproved(tx,target,approvalId,user);
                    }
                    await audit(tx,user.id,'POST_'+input.action.toUpperCase(),'Post',p.id,{status:next,approvalId});
                    results.push(view(await loadPost(tx,p.id),user));
                }
                return results;
            });
        },
        async repeat(claims,item,date,time,count,interval){
            return write(claims,async(tx,user)=>{
                const source=await checkedPost(tx,user,item),start=scheduleInstant(date,time);
                if(start===null||start<=Date.now())throw invalid('Choose a future Dubai date and time.');
                const results=[];
                for(let i=0;i<count;i++){
                    const instant=start+i*interval*60000,wall=new Date(instant+14400000).toISOString();
                    const key='repeat:'+source.id+':'+new Date(instant).toISOString(),id=stableId(key);
                    if(await tx.post.findUnique({where:{id}}))throw conflict('One of these repeat occurrences already exists.');
                    const v=parse(fields,{...oldFields(source),scheduleMode:'later',scheduleDate:wall.slice(0,10),scheduleTime:wall.slice(11,16)});
                    await validate(tx,v,true);
                    results.push(await createPost(tx,user,id,v,'draft',key));
                }
                return results;
            });
        }
    };
}

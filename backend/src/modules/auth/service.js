/** All security mutations and associated audit events use one SQL transaction. */
import { hashPassword,verifyPassword,newRefresh,digest,SESSION_MS,tokenService } from './crypto.js';

export const publicUser = user => ({id:user.id,email:user.email,displayName:user.displayName,enabled:user.enabled,
    roles:user.roles.map(r=>r.roleId),mustChangePassword:user.mustChangePassword,lastLoginAt:user.lastLoginAt});
const include={roles:true};
export const admin = user => user.roles.some(r=>r.roleId==='ADMINISTRATOR');
const hasRole = user => user.roles.some(r=>['ADMINISTRATOR','STAFF'].includes(r.roleId));
export const audit=(db,actorId,action,entityType,entityId,details={})=>db.auditEvent.create({data:{
    actorId,action,entityType,entityId,detailsJson:JSON.stringify(details)
}});
export class AuthError extends Error {
    constructor(status,code,message){super(message);this.status=status;this.code=code;}
}
export const denied=()=>new AuthError(401,'AUTH_REQUIRED','Sign in to continue.');
const invalid=()=>new AuthError(401,'INVALID_LOGIN','Email or password is incorrect, or account is temporarily unavailable.');
export const forbidden=()=>new AuthError(403,'FORBIDDEN','Administrator access is required.');
const missing=()=>new AuthError(404,'NOT_FOUND','Record not found.');
const conflict=message=>new AuthError(409,'CONFLICT',message);
export async function transaction(db,fn){
    // Retry only a database-reported rolled-back serialization/deadlock conflict.
    for(let attempt=0;;attempt++){
        try{return await db.$transaction(fn,{isolationLevel:'Serializable',maxWait:5000,timeout:12000});}
        catch(error){if(error?.code!=='P2034'||attempt>=2)throw error;}
    }
}
export function createAuth(db,secret) {
    const tokens=tokenService(secret);
    async function identity(sessionId,userId,client=db){
        const session=await client.refreshSession.findUnique({where:{id:sessionId},include:{user:{include}}});
        if(!session||session.userId!==userId||session.revokedAt||session.expiresAt<=new Date()||!session.user.enabled||!hasRole(session.user))throw denied();
        return session.user;
    }
    // Re-check identity inside privileged transactions, not just in HTTP middleware.
    async function privileged(tx,auth,requireAdmin=false){
        const user=await identity(auth.sid,auth.sub,tx);
        if(user.mustChangePassword)throw new AuthError(403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password.');
        if(requireAdmin&&!admin(user))throw forbidden();
        return user;
    }
    function credentials(user,session,refresh){return {user:publicUser(user),accessToken:tokens.issue(user.id,session.id),refresh,expiresAt:session.expiresAt};}
    return {
        current:(claims,client)=>privileged(client,claims),
        async login(email,password){
            // Initial read + expensive hashing outside the serializable transaction.
            const found=await db.user.findUnique({where:{email},include});
            const valid=await verifyPassword(password,found?.passwordHash);
            const result=await transaction(db,async tx=>{
                const user=found&&await tx.user.findUnique({where:{id:found.id},include});
                const now=new Date();
                if(!user||!user.enabled||!hasRole(user)||user.lockedUntil>now||user.passwordHash!==found.passwordHash||!valid){
                    if(user?.enabled&&(!user.lockedUntil||user.lockedUntil<=now)&&user.passwordHash===found.passwordHash){
                        const count=(user.lockedUntil?0:user.failedLoginCount)+1;
                        await tx.user.update({where:{id:user.id},data:{failedLoginCount:count,lockedUntil:count>=5?new Date(+now+15*60_000):null}});
                    }
                    await audit(tx,user?.id||null,'LOGIN_FAILED','User',user?.id||null,{});
                    return null;
                }
                const updated=await tx.user.update({where:{id:user.id},data:{failedLoginCount:0,lockedUntil:null,lastLoginAt:now},include});
                const refresh=newRefresh();
                const session=await tx.refreshSession.create({data:{userId:user.id,tokenHash:digest(refresh),expiresAt:new Date(+now+SESSION_MS),lastUsedAt:now}});
                await audit(tx,user.id,'LOGIN_SUCCESS','RefreshSession',session.id);
                return credentials(updated,session,refresh);
            });
            if(!result)throw invalid();return result;
        },
        async authenticate(token){
            const claims=tokens.verify(token);
            if(!claims)throw denied();
            return {...claims,user:await identity(claims.sid,claims.sub)};
        },
        async refresh(raw){
            const hash=digest(raw);
            const outcome=await transaction(db,async tx=>{
                const spent=await tx.rotatedRefreshToken.findUnique({where:{tokenHash:hash}});
                if(spent){
                    const session=await tx.refreshSession.findUnique({where:{id:spent.sessionId}});
                    if(session&&!session.revokedAt){
                        await tx.refreshSession.update({where:{id:session.id},data:{revokedAt:new Date()}});
                        await audit(tx,session.userId,'REFRESH_REUSE','RefreshSession',session.id);
                    }
                    return null;
                }
                const session=await tx.refreshSession.findUnique({where:{tokenHash:hash},include:{user:{include}}});
                if(!session||session.revokedAt||session.expiresAt<=new Date()||!session.user.enabled||!hasRole(session.user))return null;
                const next=newRefresh(),now=new Date();
                await tx.rotatedRefreshToken.create({data:{tokenHash:hash,sessionId:session.id}});
                // Compare-and-swap prevents two rotations of a single credential.
                const result=await tx.refreshSession.updateMany({where:{id:session.id,tokenHash:hash,revokedAt:null},data:{tokenHash:digest(next),lastUsedAt:now}});
                if(result.count!==1)throw denied();
                await audit(tx,session.userId,'REFRESH_ROTATED','RefreshSession',session.id);
                return credentials(session.user,session,next);
            });
            if(!outcome)throw denied();return outcome;
        },
        async logout(raw,accessToken){
            const claims=tokens.verify(accessToken);
            if(!raw&&!claims)return;
            await transaction(db,async tx=>{
                const candidates=[];
                if(raw){
                    const hash=digest(raw);
                    const spent=await tx.rotatedRefreshToken.findUnique({where:{tokenHash:hash}});
                    const session=await tx.refreshSession.findUnique({where:spent?{id:spent.sessionId}:{tokenHash:hash}});
                    if(session)candidates.push(session);
                }
                if(claims){
                    const session=await tx.refreshSession.findUnique({where:{id:claims.sid}});
                    if(session?.userId===claims.sub&&!candidates.some(s=>s.id===session.id))candidates.push(session);
                }
                for(const session of candidates){
                    if(session.revokedAt)continue;
                    await tx.refreshSession.update({where:{id:session.id},data:{revokedAt:new Date()}});
                    await audit(tx,session.userId,'LOGOUT','RefreshSession',session.id);
                }
            });
        },
        async sessions(auth){
            return db.refreshSession.findMany({where:{userId:auth.sub,revokedAt:null,expiresAt:{gt:new Date()}},select:{id:true,createdAt:true,lastUsedAt:true,expiresAt:true},orderBy:{createdAt:'desc'}});
        },
        async revoke(auth,id){
            await transaction(db,async tx=>{
                await identity(auth.sid,auth.sub,tx);
                const result=await tx.refreshSession.updateMany({where:{id,userId:auth.sub,revokedAt:null},data:{revokedAt:new Date()}});
                if(!result.count)throw missing();
                await audit(tx,auth.sub,'SESSION_REVOKED','RefreshSession',id);
            });
        },
        async changePassword(auth,current,next){
            if(!await verifyPassword(current,auth.user.passwordHash))throw invalid();
            if(current===next)throw conflict('Choose a different password.');
            const passwordHash=await hashPassword(next);
            await transaction(db,async tx=>{
                const user=await identity(auth.sid,auth.sub,tx);
                if(user.passwordHash!==auth.user.passwordHash)throw denied();
                await tx.user.update({where:{id:user.id},data:{passwordHash,mustChangePassword:false,failedLoginCount:0,lockedUntil:null}});
                await tx.refreshSession.updateMany({where:{userId:user.id,revokedAt:null},data:{revokedAt:new Date()}});
                await audit(tx,user.id,'PASSWORD_CHANGED','User',user.id);
            });
        },
        async users(auth){if(!admin(auth.user)||auth.user.mustChangePassword)throw forbidden();return (await db.user.findMany({include,orderBy:{createdAt:'asc'},take:500})).map(publicUser);},
        async createStaff(auth,input){
            if(!admin(auth.user)||auth.user.mustChangePassword)throw forbidden();
            const passwordHash=await hashPassword(input.password);
            return transaction(db,async tx=>{
                await privileged(tx,auth,true);
                if(await tx.user.findUnique({where:{email:input.email}}))throw conflict('An account already uses this email.');
                const user=await tx.user.create({data:{email:input.email,displayName:input.displayName,passwordHash,enabled:true,mustChangePassword:true,roles:{create:{roleId:'STAFF'}}},include});
                await audit(tx,auth.sub,'STAFF_CREATED','User',user.id);
                return publicUser(user);
            });
        },
        async updateStaff(auth,id,input){
            if(!admin(auth.user)||auth.user.mustChangePassword)throw forbidden();
            const passwordHash=input.password?await hashPassword(input.password):undefined;
            return transaction(db,async tx=>{
                await privileged(tx,auth,true);
                const user=await tx.user.findUnique({where:{id},include});
                if(!user)throw missing();
                if(admin(user)||!user.roles.some(r=>r.roleId==='STAFF'))throw forbidden();
                const data={};
                if(input.displayName!==undefined)data.displayName=input.displayName;
                if(input.enabled!==undefined)data.enabled=input.enabled;
                if(passwordHash)Object.assign(data,{passwordHash,mustChangePassword:true,lockedUntil:null,failedLoginCount:0});
                const updated=await tx.user.update({where:{id},data,include});
                if(passwordHash||input.enabled===false)await tx.refreshSession.updateMany({where:{userId:id,revokedAt:null},data:{revokedAt:new Date()}});
                await audit(tx,auth.sub,'STAFF_UPDATED','User',id,{enabled:updated.enabled,passwordReset:Boolean(passwordHash)});
                return publicUser(updated);
            });
        },
        async activity(auth){
            if(!admin(auth.user)||auth.user.mustChangePassword)throw forbidden();
            return db.auditEvent.findMany({orderBy:{createdAt:'desc'},take:200,select:{id:true,action:true,actorId:true,entityType:true,entityId:true,createdAt:true,actor:{select:{email:true,displayName:true}}}});
        },
        // Local browser records remain local. This receipt attests only to an admin's
        // planning decision for a fingerprint; it is never a PublicationJob approval.
        async localDecision(auth,items,decision,notes){
            return transaction(db,async tx=>{
                await privileged(tx,auth,true);
                const receipts=[];
                for(const item of items){
                    const entityId=digest(item.id+":"+item.fingerprint);
                    const prior=await tx.auditEvent.findFirst({where:{entityType:'LocalPlanningRevision',entityId}});
                    if(prior){
                        if(prior.action!=='LOCAL_'+decision)throw conflict('This snapshot has a different recorded decision.');
                        receipts.push({id:prior.id,fingerprint:item.fingerprint});continue;
                    }
                    const event=await audit(tx,auth.sub,'LOCAL_'+decision,'LocalPlanningRevision',entityId,{postId:item.id,fingerprint:item.fingerprint,title:item.title,notes});
                    receipts.push({id:event.id,fingerprint:item.fingerprint});
                }
                return receipts;
            });
        },
        // Existing SQL revisions are the only possible authoritative approval target.
        // Actual publication and its DB INSERT privilege remain unavailable.
        async review(auth,revisionId,decision,notes){
            return transaction(db,async tx=>{
                await privileged(tx,auth,true);
                const revision=await tx.postRevision.findUnique({where:{id:revisionId},include:{post:true,media:true}});
                if(!revision||revision.post.archivedAt)throw missing();
                if(revision.post.workspaceOwnerId)throw conflict("Use the shared workspace Approval Center for managed revisions.");
                if(decision==="APPROVED"&&revision.media?.length)throw conflict("SQL media preview is not integrated; review the local content or wait for media integration.");
                const newest=await tx.postRevision.findFirst({where:{postId:revision.postId},orderBy:{revisionNumber:'desc'}});
                if(newest?.id!==revisionId)throw conflict('Only the latest revision may be reviewed.');
                const prior=await tx.approvalDecision.findFirst({where:{revisionId},orderBy:{decidedAt:'desc'}});
                if(prior)throw conflict('Revision already reviewed; create a new revision to change the decision.');
                const record=await tx.approvalDecision.create({data:{revisionId,reviewerId:auth.sub,decision,notes}});
                await audit(tx,auth.sub,'REVISION_'+decision,'PostRevision',revisionId);
                return record;
            });
        },
        async pending(auth){
            if(!admin(auth.user)||auth.user.mustChangePassword)throw forbidden();
            const rows=await db.postRevision.findMany({where:{post:{archivedAt:null,workspaceOwnerId:null},approvals:{none:{}}},include:{post:{include:{revisions:{select:{id:true},orderBy:{revisionNumber:'desc'},take:1}}},targets:true,media:{include:{media:true}}},orderBy:{createdAt:'desc'},take:100});
            // BigInt byte sizes are intentionally not returned; content storage is a later module.
            return rows.filter(r=>r.post.revisions[0]?.id===r.id).map(r=>({id:r.id,title:r.title,caption:r.caption,revisionNumber:r.revisionNumber,targets:r.targets.map(t=>({platformId:t.platformId,caption:t.caption,scheduledAt:t.scheduledAt})),media:r.media.map(m=>({name:m.media.originalName,sha256:m.media.sha256}))}));
        },
    };
}

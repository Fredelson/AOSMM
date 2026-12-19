/** Notification-only workflow outbox. The immutable audit ledger supplies facts;
 * no workflow can create approvals, authorize publishing, or access provider tokens.
 * Commit SENDING before I/O; never automatically replay uncertain outcomes. */
import {admin,audit,transaction,AuthError,forbidden} from '../auth/service.js';
import {createVault} from '../social/vault.js';
import {createWebhook,validKey,webhookUrl} from './webhook.js';
const groups={approvalAlerts:['POST_SUBMIT','POST_APPROVE','POST_REJECT'],publishingAlerts:['PUBLICATION_CONFIRMED','PUBLICATION_BLOCKED','PUBLICATION_UNCERTAIN','PUBLICATION_MANUAL_RECORDED'],analyticsAlerts:['ANALYTICS_SYNC_FINISHED']};
export const allowedActions=control=>Object.entries(groups).flatMap(([k,v])=>control[k]?v:[]);
const conflict=message=>new AuthError(409,'AUTOMATION_CONFLICT',message);
const bad=message=>new AuthError(400,'AUTOMATION_INVALID',message);
const notFound=()=>new AuthError(404,'AUTOMATION_NOT_FOUND','Delivery record not found.');
const controlId='global',eventFields={id:true,action:true,entityType:true,entityId:true,createdAt:true};
const eventInclude={event:{select:eventFields}};
const publicControl=c=>({enabled:c.enabled,version:c.version,configured:Boolean(c.encryptedKey),enabledAt:c.enabledAt,approvalAlerts:c.approvalAlerts,publishingAlerts:c.publishingAlerts,analyticsAlerts:c.analyticsAlerts,webhookUrl});
const publicJob=j=>({eventId:j.eventId,action:j.event.action,entityType:j.event.entityType,entityId:j.event.entityId,occurredAt:j.event.createdAt,state:j.state,attempts:j.attempts,reason:j.reason,configurationVersion:j.configurationVersion,createdAt:j.createdAt,updatedAt:j.updatedAt});
const payload=j=>({schemaVersion:1,eventId:j.eventId,eventType:j.event.action,entityType:j.event.entityType,entityId:j.event.entityId,occurredAt:new Date(j.event.createdAt).toISOString(),notificationOnly:true});
export function createAutomation(db,auth,key,{clock=()=>new Date(),deliver=createWebhook()}={}){
    const vault=createVault(key);
    async function privileged(tx,claims){const user=await auth.current(claims,tx);if(!admin(user))throw forbidden();return user;}
    async function control(tx){const c=await tx.automationControl.findUnique({where:{id:controlId}});if(!c)throw new AuthError(503,'AUTOMATION_UNAVAILABLE','Automation database is not ready.');return c;}
    async function active(tx,c){
        if(!c.enabled||!c.actorId||!c.encryptedKey)return false;
        const u=await tx.user.findUnique({where:{id:c.actorId},select:{enabled:true,mustChangePassword:true,roles:{select:{roleId:true}}}});
        return Boolean(u?.enabled&&!u.mustChangePassword&&admin(u));
    }
    async function status(claims){return transaction(db,async tx=>{await privileged(tx,claims);return publicControl(await control(tx));});}
    async function configure(claims,input){
        return transaction(db,async tx=>{
            const user=await privileged(tx,claims),c=await control(tx);
            if(c.version!==input.version)throw conflict('Settings changed. Refresh before saving.');
            let encrypted=c.encryptedKey;
            if(input.clearKey)encrypted=null;
            if(input.key!==undefined){if(!validKey(input.key)||input.clearKey)throw bad('Use a generated 64-character lowercase hexadecimal key.');encrypted=vault.seal('automation','n8n',input.key);}
            if(input.enabled&&!encrypted)throw bad('Configure the shared webhook key before enabling delivery.');
            const changed=await tx.automationControl.updateMany({where:{id:controlId,version:c.version},data:{enabled:input.enabled,version:{increment:1},actorId:input.enabled?user.id:null,encryptedKey:encrypted,enabledAt:input.enabled?clock():null,approvalAlerts:input.approvalAlerts,publishingAlerts:input.publishingAlerts,analyticsAlerts:input.analyticsAlerts}});
            if(changed.count!==1)throw conflict('Settings changed. Refresh before saving.');
            // Never send pending jobs under a newer configuration or different receiver key.
            await tx.automationJob.updateMany({where:{state:'PENDING'},data:{state:'CANCELLED',reason:'CONFIGURATION_CHANGED'}});
            await audit(tx,user.id,'AUTOMATION_SETTINGS_CHANGED','AutomationControl',controlId,{enabled:input.enabled,credentialChanged:input.key!==undefined||Boolean(input.clearKey)});
            return publicControl(await control(tx));
        });
    }
    async function list(claims,{limit=50,state='all',cursor}={}){
        return transaction(db,async tx=>{
            await privileged(tx,claims);
            const rows=await tx.automationJob.findMany({where:{...(state==='all'?{}:{state}),},...(cursor?{cursor:{eventId:cursor},skip:1}:{}),orderBy:[{createdAt:'desc'},{eventId:'desc'}],include:eventInclude,take:limit+1});
            const counts=await tx.automationJob.groupBy({by:['state'],_count:{_all:true}});
            return {items:rows.slice(0,limit).map(publicJob),nextCursor:rows.length>limit?rows[limit-1].eventId:null,counts:Object.fromEntries(counts.map(x=>[x.state,x._count._all]))};
        });
    }
    async function enqueueTest(claims){
        return transaction(db,async tx=>{
            const u=await privileged(tx,claims),c=await control(tx);
            if(!await active(tx,c))throw conflict('Enable automation with an active administrator and key first.');
            // At most one unresolved test at a time.
            const pending=await tx.automationJob.findFirst({where:{configurationVersion:c.version,state:{in:['PENDING','SENDING']},event:{action:'AUTOMATION_TEST_REQUESTED'}}});
            if(pending)throw conflict('A test notification is already pending.');
            const e=await audit(tx,u.id,'AUTOMATION_TEST_REQUESTED','AutomationControl',controlId);
            return publicJob(await tx.automationJob.create({data:{eventId:e.id,configurationVersion:c.version,state:'PENDING',reason:'TEST_REQUESTED'},include:eventInclude}));
        });
    }
    async function retry(claims,id,attempts){
        return transaction(db,async tx=>{
            const u=await privileged(tx,claims),c=await control(tx);
            if(!await active(tx,c))throw conflict('Enable automation before retrying.');
            const j=await tx.automationJob.findUnique({where:{eventId:id},include:eventInclude});if(!j)throw notFound();
            if(!['UNCERTAIN','FAILED'].includes(j.state)||j.attempts!==attempts||j.attempts>=3||j.configurationVersion!==c.version)throw conflict('This delivery cannot be retried. Refresh and review the current state.');
            const update=await tx.automationJob.updateMany({where:{eventId:id,state:j.state,attempts},data:{state:'PENDING',reason:'ADMIN_RETRY_REQUESTED'}});
            if(update.count!==1)throw conflict('Delivery state changed.');
            await audit(tx,u.id,'AUTOMATION_RETRY_REQUESTED','AutomationJob',id,{attempts});
            return publicJob(await tx.automationJob.findUnique({where:{eventId:id},include:eventInclude}));
        });
    }
    async function discoverAndClaim(){
        return transaction(db,async tx=>{
            const c=await control(tx),now=clock();
            // A process crash after a durable claim is uncertain, never automatically retried.
            const recovery=await tx.automationJob.updateMany({where:{state:'SENDING',updatedAt:{lt:new Date(+now-120000)}},data:{state:'UNCERTAIN',reason:'INTERRUPTED_DELIVERY'}});
            if(recovery.count)await audit(tx,null,'AUTOMATION_INTERRUPTED_DELIVERIES','AutomationControl',controlId,{count:recovery.count});
            if(!await active(tx,c)){
                if(c.enabled){
                    await tx.automationControl.updateMany({where:{id:controlId,version:c.version},data:{enabled:false,actorId:null,enabledAt:null,version:{increment:1}}});
                    await tx.automationJob.updateMany({where:{state:'PENDING'},data:{state:'CANCELLED',reason:'ADMIN_INACTIVE'}});
                    await audit(tx,null,'AUTOMATION_DISABLED','AutomationControl',controlId,{reason:'ADMIN_INACTIVE'});
                }
                return null;
            }
            const actions=allowedActions(c);
            if(actions.length){
                // Select only new allowlisted audit IDs, never text, details, credentials or prior events.
                const events=await tx.auditEvent.findMany({where:{action:{in:actions},createdAt:{gte:c.enabledAt},automationJob:null},select:{id:true},orderBy:[{createdAt:'asc'},{id:'asc'}],take:20});
                for(const e of events)await tx.automationJob.create({data:{eventId:e.id,configurationVersion:c.version,state:'PENDING',reason:'EVENT_QUEUED'}});
            }
            const j=await tx.automationJob.findFirst({where:{state:'PENDING',configurationVersion:c.version,attempts:{lt:3}},orderBy:[{createdAt:'asc'},{eventId:'asc'}]});
            if(!j)return null;
            const updated=await tx.automationJob.updateMany({where:{eventId:j.eventId,state:'PENDING',attempts:j.attempts},data:{state:'SENDING',attempts:{increment:1},reason:'DURABLE_CLAIM'}});
            return updated.count===1?j.eventId:null;
        });
    }
    async function tick(){
        const id=await discoverAndClaim();if(!id)return null;
        try{
            // Final serializable guard excludes concurrent settings changes while the
            // bounded local request is made. Never wrap network I/O in a retrying TX.
            return await db.$transaction(async tx=>{
                const j=await tx.automationJob.findUnique({where:{eventId:id},include:eventInclude}),c=await control(tx);
                if(j?.state!=='SENDING')return null;
                let state='CANCELLED',reason='CONFIGURATION_CHANGED';
                if(j.configurationVersion===c.version&&await active(tx,c)){
                    const allowed=j.event.action==='AUTOMATION_TEST_REQUESTED'||allowedActions(c).includes(j.event.action);
                    if(allowed){
                        let token;
                        try{token=vault.open('automation','n8n',c.encryptedKey);if(!validKey(token))throw Error('Invalid key');}
                        catch{state='FAILED';reason='CREDENTIAL_UNAVAILABLE';}
                        if(token&&validKey(token)){
                            try{await deliver(payload(j),token);state='DELIVERED';reason='ACKNOWLEDGED';}
                            catch{state='UNCERTAIN';reason='ACKNOWLEDGEMENT_UNVERIFIED';}
                        }
                    }
                }
                await tx.automationJob.updateMany({where:{eventId:id,state:'SENDING',attempts:j.attempts},data:{state,reason}});
                await audit(tx,null,'AUTOMATION_DELIVERY_RESULT','AutomationJob',id,{state,reason,attempts:j.attempts});
                return {eventId:id,state};
            },{isolationLevel:'Serializable',maxWait:5000,timeout:12000});
        }catch{
            // A lost SQL commit may have left a successful delivery recorded.
            // Only an unresolved SENDING row is marked uncertain; no second send.
            await transaction(db,async tx=>{
                const change=await tx.automationJob.updateMany({where:{eventId:id,state:'SENDING'},data:{state:'UNCERTAIN',reason:'TRANSACTION_OUTCOME_UNVERIFIED'}});
                if(change.count)await audit(tx,null,'AUTOMATION_DELIVERY_RESULT','AutomationJob',id,{state:'UNCERTAIN'});
            });
            return {eventId:id,state:'UNCERTAIN'};
        }
    }
    return {status,configure,list,enqueueTest,retry,tick};
}

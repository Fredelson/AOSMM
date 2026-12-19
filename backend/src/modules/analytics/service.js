/** Append-only analytics; API reads are scoped to the current verified identity
 * and the confirmed Step 22 dispatch. Separate source histories by design. */
import {randomUUID} from 'node:crypto';
import {admin,audit,transaction,AuthError,forbidden} from '../auth/service.js';
import {createVault} from '../social/vault.js';
import {createProvider} from '../social/provider.js';
import {createAnalyticsProvider,keys,count} from './provider.js';
import {buildReport,dispatchInclude,MAX_ROWS} from './report.js';
const DAY=86400000,LEASE=300000,BATCH=3;
const conflict=message=>new AuthError(409,'ANALYTICS_CONFLICT',message);
const bad=message=>new AuthError(400,'ANALYTICS_INVALID',message);
const notFound=()=>new AuthError(404,'ANALYTICS_TARGET_NOT_FOUND','Published target not found.');
const sources=['API','MANUAL'],published=['PUBLISHED','MANUAL_RECORDED'];
const controlId='global';
const publicControl=c=>({enabled:c.enabled,version:c.version,lastRunAt:c.lastRunAt,lastResult:c.lastResult,nextRunAt:c.nextRunAt,leaseUntil:c.leaseUntil});
const dispatchWhere={state:{in:published}};
const metricsData=m=>Object.fromEntries(keys.map(k=>[k,count(m[k])===null?null:BigInt(m[k])]));
const currentDate=(date,now)=>{const value=new Date(date);if(!Number.isFinite(+value)||+value>+now||+value<0)throw bad('Measurement must be a valid past or present UTC timestamp.');return value;};
export function dateRange(from,to){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to))throw bad('Choose start and end dates.');
    const valid=s=>{const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:NaN;};
    const a=valid(from),b=valid(to);if(!Number.isFinite(a)||!Number.isFinite(b)||b<a||b-a>365*DAY)throw bad('Choose a valid date range of at most 366 days.');
    return {gte:new Date(a-4*3600000),lt:new Date(b+DAY-4*3600000)};
}
export function createAnalytics(db,auth,key,{clock=()=>new Date(),verify=createProvider(),provider=createAnalyticsProvider()}={}){
    const vault=createVault(key);
    async function privileged(tx,claims){const user=await auth.current(claims,tx);if(!admin(user))throw forbidden();return user;}
    const control=tx=>tx.analyticsControl.findUnique({where:{id:controlId}});
    async function mustControl(tx){const c=await control(tx);if(!c)throw new AuthError(503,'ANALYTICS_UNAVAILABLE','Analytics database is not ready.');return c;}
    async function getDispatch(tx,id){return tx.publicationDispatch.findUnique({where:{targetId:id},include:dispatchInclude});}
    function requirePublished(d){if(!d||!published.includes(d.state)||!d.externalPostId)throw notFound();}
    async function appendPost(tx,d,source,actorId,at,m){
        requirePublished(d);const data=metricsData(m);if(keys.every(k=>data[k]===null))throw bad('Enter at least one known metric.');
        const old=await tx.analyticsPostSnapshot.findFirst({where:{targetId:d.targetId,source,measuredAt:at}});
        if(old)throw conflict('A snapshot already exists at this timestamp; choose a distinct measurement time.');
        const row=await tx.analyticsPostSnapshot.create({data:{id:randomUUID(),targetId:d.targetId,source,actorId,measuredAt:at,...data}});
        await audit(tx,actorId,'ANALYTICS_POST_RECORDED','AnalyticsPostSnapshot',row.id,{targetId:d.targetId,source});
        return {id:row.id,source,measuredAt:at};
    }
    async function appendAccount(tx,platformId,accountId,source,actorId,at,followers){
        if(count(followers)===null)throw bad('Provide a nonnegative whole follower count.');
        const old=await tx.analyticsAccountSnapshot.findFirst({where:{platformId,accountId,source,measuredAt:at}});
        if(old)throw conflict('A snapshot already exists at this timestamp.');
        const row=await tx.analyticsAccountSnapshot.create({data:{id:randomUUID(),platformId,accountId,source,actorId,measuredAt:at,followers:BigInt(followers)}});
        await audit(tx,actorId,'ANALYTICS_ACCOUNT_RECORDED','AnalyticsAccountSnapshot',row.id,{platformId,source});
        return {id:row.id,source,measuredAt:at};
    }
    async function report(claims,{source,from,to,platform,targetId}){
        if(!sources.includes(source))throw bad('Choose a measurement source.');
        const measuredAt=dateRange(from,to),platformWhere=platform==='all'?{}:{platformId:platform};
        return transaction(db,async tx=>{
            await privileged(tx,claims);
            const posts=await tx.analyticsPostSnapshot.findMany({where:{source,measuredAt,...(targetId?{targetId}:{}),...(platform==='all'?{}:{dispatch:{queuePlan:platformWhere}})},include:{dispatch:{include:dispatchInclude}},orderBy:{measuredAt:'desc'},take:MAX_ROWS+1});
            const accounts=targetId?[]:await tx.analyticsAccountSnapshot.findMany({where:{source,measuredAt,...platformWhere},orderBy:{measuredAt:'desc'},take:MAX_ROWS+1});
            if(posts.length>MAX_ROWS||accounts.length>MAX_ROWS)throw bad('Too many observations. Narrow the date range or platform.');
            return {source,from,to,platform,...buildReport(posts,accounts)};
        });
    }
    async function targets(claims,limit,cursor){
        return transaction(db,async tx=>{
            await privileged(tx,claims);
            const ds=await tx.publicationDispatch.findMany({where:{...dispatchWhere,...(cursor?{targetId:{gt:cursor}}:{})},include:dispatchInclude,orderBy:{targetId:'asc'},take:limit+1});
            return {items:ds.slice(0,limit).map(d=>({targetId:d.targetId,platform:d.queuePlan.platformId,title:d.queuePlan.target.revision.title,revisionNumber:d.queuePlan.target.revision.revisionNumber,externalPostId:d.externalPostId,receipt:d.state})),nextCursor:ds.length>limit?ds[limit-1].targetId:null};
        });
    }
    async function addPost(claims,input){return transaction(db,async tx=>{
        const user=await privileged(tx,claims),d=await getDispatch(tx,input.targetId);
        requirePublished(d);const at=currentDate(input.measuredAt,clock());if(+at<+new Date(d.createdAt))throw bad('Measurement predates the publication handoff.');
        return appendPost(tx,d,'MANUAL',user.id,at,input.metrics);
    });}
    async function addAccount(claims,input){return transaction(db,async tx=>{
        const user=await privileged(tx,claims),at=currentDate(input.measuredAt,clock());
        return appendAccount(tx,input.platformId,input.accountId.replace(/^@/,'').toLowerCase(),'MANUAL',user.id,at,input.followers);
    });}
    async function status(claims){return transaction(db,async tx=>{await privileged(tx,claims);return publicControl(await mustControl(tx));});}
    async function setEnabled(claims,{enabled,version}){
        return transaction(db,async tx=>{
            const user=await privileged(tx,claims),c=await mustControl(tx);
            if(c.version!==version)throw conflict('Synchronization settings changed; refresh.');
            // Revoking the lease prevents an interrupted read from writing stale results.
            const update=await tx.analyticsControl.updateMany({where:{id:controlId,version},data:{enabled,actorId:enabled?user.id:null,version:{increment:1},runId:null,leaseUntil:null,nextRunAt:enabled?clock():null}});
            if(update.count!==1)throw conflict('Synchronization settings changed; refresh.');
            await audit(tx,user.id,enabled?'ANALYTICS_SYNC_ENABLED':'ANALYTICS_SYNC_DISABLED','AnalyticsControl',controlId);
            return publicControl(await mustControl(tx));
        });
    }
    async function validActor(tx,id){
        if(!id)return false;const u=await tx.user.findUnique({where:{id},select:{enabled:true,mustChangePassword:true,roles:{select:{roleId:true}}}});
        return !!u?.enabled&&!u.mustChangePassword&&admin(u);
    }
    async function claim(claims){
        return transaction(db,async tx=>{
            const c=await mustControl(tx),now=clock(),user=claims?await privileged(tx,claims):null;
            if(!user&&(!c.enabled||c.nextRunAt&&+c.nextRunAt>+now))return null;
            if(c.runId&&+c.leaseUntil>+now){if(user)throw conflict('Another synchronization is running.');return null;}
            if(!user&&!await validActor(tx,c.actorId)){
                await tx.analyticsControl.updateMany({where:{id:controlId,version:c.version},data:{enabled:false,actorId:null,version:{increment:1},runId:null,leaseUntil:null,nextRunAt:null,lastResult:'AUTHORIZING_ADMIN_INACTIVE'}});
                return null;
            }
            const runId=randomUUID(),result=await tx.analyticsControl.updateMany({where:{id:controlId,version:c.version},data:{runId,leaseUntil:new Date(+now+LEASE),version:{increment:1}}});
            if(result.count!==1){if(user)throw conflict('Synchronization changed; refresh.');return null;}
            await audit(tx,user?.id??null,'ANALYTICS_SYNC_STARTED','AnalyticsControl',controlId);
            return {runId,cursor:c.cursor,actorId:user?.id??c.actorId};
        });
    }
    async function lease(tx,run){const c=await control(tx);return c?.runId===run.runId&&+c.leaseUntil>+clock()&&await validActor(tx,run.actorId);}
    async function unchanged(tx,run,c){if(!await lease(tx,run))return false;const current=await tx.socialConnection.findUnique({where:{platformId:c.platformId}});return current?.status==='VERIFIED'&&current.version===c.version&&current.externalAccountId===c.externalAccountId;}
    async function run(claims=null){
        const claimData=await claim(claims);if(!claimData)return null;
        let saved=0,unavailable=0,skipped=0,next=claimData.cursor,result='SYNC_INTERRUPTED';
        try{
            const conns=await db.socialConnection.findMany({where:{status:'VERIFIED'},orderBy:{platformId:'asc'}});
            const active=new Map(),cutoff=new Date(+clock()-DAY);
            // Account-level reads only, three fixed slots. Each identity is verified before any insight read.
            for(const c of conns){
                if(!await lease(db,claimData))break;
                try{
                    const token=vault.open(c.platformId,c.externalAccountId,c.encryptedToken),identity=await verify(c.platformId,token);
                    if(identity.externalAccountId!==c.externalAccountId)throw Error('Identity mismatch');
                    active.set(c.platformId,{c,token});
                    const recent=await db.analyticsAccountSnapshot.findFirst({where:{platformId:c.platformId,accountId:c.externalAccountId,source:'API',measuredAt:{gte:cutoff}}});
                    if(recent){skipped++;continue;}
                    if(!await unchanged(db,claimData,c)){skipped++;continue;}
                    const value=await provider.account(c.platformId,c.externalAccountId,token);
                    if(count(value)===null){unavailable++;continue;}
                    const ok=await transaction(db,async tx=>{if(!await unchanged(tx,claimData,c))return false;await appendAccount(tx,c.platformId,c.externalAccountId,'API',null,clock(),value);return true;});
                    if(ok)saved++;else skipped++;
                }catch{unavailable++;}
            }
            const ds=await db.publicationDispatch.findMany({where:{state:'PUBLISHED',queuePlan:{platformId:{in:['facebook','threads']}},...(next?{targetId:{gt:next}}:{})},orderBy:{targetId:'asc'},take:BATCH+1,include:dispatchInclude});
            for(const d of ds.slice(0,BATCH)){
                if(!await lease(db,claimData))break;
                const platform=d.queuePlan.platformId,identity=active.get(platform);next=d.targetId;
                if(!identity||identity.c.externalAccountId!==d.accountId||!d.externalPostId){skipped++;continue;}
                try{
                    const recent=await db.analyticsPostSnapshot.findFirst({where:{targetId:d.targetId,source:'API',measuredAt:{gte:cutoff}}});
                    if(recent){skipped++;continue;}
                    if(!await unchanged(db,claimData,identity.c)){skipped++;continue;}
                    const m=await provider.post(platform,d.accountId,d.externalPostId,identity.token);
                    if(keys.every(k=>count(m[k])===null)){unavailable++;continue;}
                    const ok=await transaction(db,async tx=>{
                        if(!await unchanged(tx,claimData,identity.c))return false;
                        const latest=await getDispatch(tx,d.targetId);
                        if(latest?.state!=='PUBLISHED'||latest.externalPostId!==d.externalPostId||latest.accountId!==d.accountId)return false;
                        await appendPost(tx,latest,'API',null,clock(),m);return true;
                    });
                    if(ok)saved++;else skipped++;
                }catch{unavailable++;}
            }
            if(ds.length<=BATCH)next=null;
            result='SAVED '+saved+'; UNAVAILABLE '+unavailable+'; SKIPPED '+skipped;
        }finally{
            await transaction(db,async tx=>{
                const c=await mustControl(tx);if(c.runId!==claimData.runId)return;
                await tx.analyticsControl.updateMany({where:{id:controlId,version:c.version,runId:claimData.runId},data:{version:{increment:1},cursor:next,runId:null,leaseUntil:null,lastRunAt:clock(),lastResult:result,nextRunAt:c.enabled?new Date(+clock()+(next?15*60000:DAY)):null}});
                await audit(tx,claims?claimData.actorId:null,'ANALYTICS_SYNC_FINISHED','AnalyticsControl',controlId,{saved,unavailable,skipped});
            });
        }
        return {saved,unavailable,skipped,more:Boolean(next)};
    }
    return {report,targets,addPost,addAccount,status,setEnabled,sync:run,tick:()=>run()};
}

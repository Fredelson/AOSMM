/** Aggregate cumulative observations, not sums of historical snapshots.
 * API and manual sources must be queried separately. Missing != zero. */
import {keys,count} from './provider.js';
export const MAX_ROWS=5000;
export const asNumber=value=>typeof value==='bigint'&&value>=0n&&value<=BigInt(Number.MAX_SAFE_INTEGER)?Number(value):count(value);
export const numericMetrics=row=>Object.fromEntries(keys.map(k=>[k,asNumber(row[k])]));
export const engagement=m=>{const sum=m.likes+m.comments+m.shares;return ['likes','comments','shares'].every(k=>count(m[k])!==null)&&Number.isSafeInteger(sum)?sum:null;};
export const rate=m=>engagement(m)!==null&&m.reach>0?engagement(m)/m.reach*100:null;
const iso=value=>new Date(value).toISOString();
export const platforms=['facebook','instagram','threads','tiktok','x'];
export const dispatchInclude={queuePlan:{include:{target:{include:{revision:{select:{title:true,campaign:true,postId:true,revisionNumber:true}}}}}}};
export function postView(row){
    const d=row.dispatch,p=d.queuePlan,r=p.target.revision,m=numericMetrics(row);
    return {id:row.id,targetId:row.targetId,postId:r.postId,revisionNumber:r.revisionNumber,title:r.title,campaign:r.campaign||'',platform:p.platformId,
        source:row.source,externalPostId:d.externalPostId,receipt:d.state,measuredAt:iso(row.measuredAt),capturedAt:iso(row.capturedAt),metrics:m,engagement:engagement(m),rate:rate(m)};
}
export function accountView(row){return {id:row.id,platform:row.platformId,accountId:row.accountId,source:row.source,measuredAt:iso(row.measuredAt),capturedAt:iso(row.capturedAt),followers:asNumber(row.followers)};}
export function totals(rows){
    const result={};for(const k of keys){const known=rows.filter(x=>x.metrics[k]!==null),sum=known.reduce((n,x)=>n+x.metrics[k],0);result[k]={value:rows.length&&known.length===rows.length&&Number.isSafeInteger(sum)?sum:null,available:known.length,total:rows.length};}
    return result;
}
export function buildReport(posts,accounts){
    // Sort defensively and select latest once per target within the filter range.
    const history=posts.map(postView).sort((a,b)=>b.measuredAt.localeCompare(a.measuredAt)||b.id.localeCompare(a.id));
    const latest=new Map();
    for(const p of history)if(!latest.has(p.targetId))latest.set(p.targetId,p);
    const rows=[...latest.values()];
    const platformGroups=platforms.map(platform=>{const list=rows.filter(p=>p.platform===platform);return {platform,count:list.length,metrics:totals(list)};});
    const groups=new Map();
    for(const p of rows){if(!p.campaign)continue;const key=JSON.stringify([p.campaign,p.platform]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
    const campaigns=[...groups.values()].map(list=>({campaign:list[0].campaign,platform:list[0].platform,count:list.length,metrics:totals(list)}));
    const accountHistory=accounts.map(accountView).sort((a,b)=>a.measuredAt.localeCompare(b.measuredAt)||a.id.localeCompare(b.id));
    const accountGroups=new Map();
    for(const a of accountHistory){const key=JSON.stringify([a.platform,a.accountId,a.source]);if(!accountGroups.has(key))accountGroups.set(key,[]);accountGroups.get(key).push(a);}
    const followers=[...accountGroups.values()].map(points=>({platform:points[0].platform,accountId:points[0].accountId,source:points[0].source,current:points.at(-1).followers,
        change:points.length>1?points.at(-1).followers-points[0].followers:null,points}));
    return {rows,history,accountHistory,platforms:platformGroups,campaigns,followers,totals:totals(rows)};
}

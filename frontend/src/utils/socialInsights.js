/** Read-only future API snapshot contract. Missing/null never becomes zero.
 * Only explicitly recorded API snapshots on already-published local records
 * participate; no data is generated from approval/schedule state. */
import { PLATFORM_IDS } from "../constants/platforms";
import { day } from "./analytics";
export const metricKeys=["likes","comments","shares","views","reach","impressions","saves","clicks"];
export function countValue(value){return Number.isSafeInteger(value)&&value>=0?value:null;}
export function engagementRate(metrics){
    if(!metrics||!(metrics.reach>0)||["likes","comments","shares"].some(k=>countValue(metrics[k])===null))return null;
    return (metrics.likes+metrics.comments+metrics.shares)/metrics.reach*100;
}
const validDate=value=>typeof value==="string"&&Number.isFinite(Date.parse(value));
export function platformUrl(value,platform){
    const hosts={facebook:["facebook.com","fb.watch"],instagram:["instagram.com"],tiktok:["tiktok.com"],threads:["threads.com","threads.net"],x:["x.com","twitter.com"]};
    try{const url=new URL(value);return url.protocol==="https:"&&!url.username&&!url.password&&hosts[platform]?.some(host=>url.hostname===host||url.hostname.endsWith("."+host))?url.href:"";}catch{return "";}
}
// Snapshot identities are per platform/external ID. Choose most recent within selected range.
export function socialRows(posts,{platform="all",from="",to="",postId=""}={}){
    const all=new Map();
    for(const post of posts){
        if(post.status!=="published"||(postId&&post.id!==postId))continue;
        for(const sample of Array.isArray(post.socialInsights)?post.socialInsights:[]){
            if(sample?.source!=="official-api"||!PLATFORM_IDS.includes(sample.platform)||!post.values?.platforms?.includes(sample.platform)||!sample.externalPostId||!validDate(sample.measuredAt))continue;
            if(platform!=="all"&&sample.platform!==platform)continue;
            const date=day(sample.measuredAt);if((from&&date<from)||(to&&date>to))continue;
            const key=sample.platform+":"+sample.externalPostId;
            if(all.has(key)&&Date.parse(all.get(key).measuredAt)>=Date.parse(sample.measuredAt))continue;
            const metrics=Object.fromEntries(metricKeys.map(k=>[k,countValue(sample.metrics?.[k])]));
            const comments=Array.isArray(sample.comments)?sample.comments.filter(c=>c&&typeof c.id==="string"&&typeof c.text==="string"&&validDate(c.createdAt)).map(c=>({id:c.id,text:c.text,username:typeof c.username==="string"?c.username:"Unavailable",createdAt:c.createdAt,likes:countValue(c.likes)})):[];
            all.set(key,{key,postId:post.id,title:post.values?.title||"Untitled",campaign:post.values?.campaign||"",platform:sample.platform,externalPostId:String(sample.externalPostId),measuredAt:sample.measuredAt,url:platformUrl(sample.url,sample.platform),metrics,comments,rate:engagementRate(metrics),publishedAt:validDate(sample.publishedAt)?sample.publishedAt:null});
        }
    }
    return [...all.values()].sort((a,b)=>b.measuredAt.localeCompare(a.measuredAt));
}
/** Sum only an explicitly complete set of metrics; never treat missing as zero. */
export function totalMetric(rows,key){
    if(!rows.length||rows.some(row=>countValue(row.metrics[key])===null))return null;
    return rows.reduce((total,row)=>total+row.metrics[key],0);
}

/** Read account-level snapshots from a separate future backend cache.
 * This frontend never writes that cache. Per-account histories avoid double-counting
 * followers across multiple accounts or different social networks. */
export const ACCOUNT_INSIGHTS_KEY="aosmm.social-account-insights.v1";
export function readAccountInsights(){
    try{const raw=JSON.parse(localStorage.getItem(ACCOUNT_INSIGHTS_KEY)||"[]");return Array.isArray(raw)?raw:[];}catch{return [];}
}
export function followerHistories(samples,{platform="all",from="",to=""}={}){
    const groups=new Map();
    for(const sample of samples){
        if(sample?.source!=="official-api"||!PLATFORM_IDS.includes(sample.platform)||typeof sample.accountId!=="string"||!sample.accountId||!validDate(sample.measuredAt)||countValue(sample.followers)===null)continue;
        if(platform!=="all"&&platform!==sample.platform)continue;
        const date=day(sample.measuredAt);if((from&&date<from)||(to&&date>to))continue;
        const key=sample.platform+":"+sample.accountId;
        if(!groups.has(key))groups.set(key,{key,platform:sample.platform,account:sample.accountId,points:new Map()});
        const group=groups.get(key);
        const old=group.points.get(date);
        if(!old||Date.parse(old.measuredAt)<Date.parse(sample.measuredAt))group.points.set(date,{date,measuredAt:sample.measuredAt,followers:sample.followers});
    }
    return [...groups.values()].map(group=>{
        const points=[...group.points.values()].sort((a,b)=>a.date.localeCompare(b.date));
        return {...group,points,current:points.at(-1).followers,change:points.length>1?points.at(-1).followers-points[0].followers:null};
    });
}
/** A minimum of three comparable post measurements per hour is required.
 * Observed associations are descriptive, not a guaranteed optimal posting time. */
export function postingTimes(rows,platform){
    const hours=new Map();
    for(const r of rows){
        if(r.platform!==platform||r.rate===null||!r.publishedAt)continue;
        const hour=new Date(Date.parse(r.publishedAt)+14400000).toISOString().slice(11,13);
        const old=hours.get(hour)||{hour,count:0,total:0};
        old.count++;old.total+=r.rate;hours.set(hour,old);
    }
    return [...hours.values()].filter(h=>h.count>=3).map(h=>({...h,average:h.total/h.count})).sort((a,b)=>b.average-a.average||a.hour.localeCompare(b.hour));
}

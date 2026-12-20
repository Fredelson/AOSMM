/** Dubai-local batch plans; every new or modified post requires manual approval. */
import { dubaiToday, scheduleInstant, validateSchedule } from "./scheduleUtils";
import { createContentSchema } from "../schemas/createContentSchema";
import { displayStatus } from "./postWorkflow";
import { PLATFORM_LABELS } from "../constants/platforms";
export function batchSlots(date,time,count,intervalMinutes,now=Date.now()) {
    const start=scheduleInstant(date,time);
    if(start===null||start<=now) throw Error("Choose a future Dubai schedule.");
    if(!Number.isInteger(count)||count<1||count>50||!Number.isInteger(intervalMinutes)||intervalMinutes<1||intervalMinutes>10080) throw Error("Choose 1–50 posts and a valid interval (1 minute to 7 days).");
    return Array.from({length:count},(_,i)=>{
        const instant=start+i*intervalMinutes*60000;
        const wall=new Date(instant+14400000).toISOString();
        return {scheduleMode:"later",scheduleDate:wall.slice(0,10),scheduleTime:wall.slice(11,16),scheduledAt:new Date(instant).toISOString()};
    });
}
export function recurrenceRecords(source,date,time,count,intervalMinutes) {
    const slots=batchSlots(date,time,count,intervalMinutes);
    const now=new Date().toISOString();
    return slots.map(slot=>{
        const {scheduledAt,...schedule}=slot;
        const values=createContentSchema.parse({...source.values,...schedule});
        // A deterministic occurrence ID prevents generating the same source/slot twice.
        return {id:`repeat:${source.id}:${scheduledAt}`,status:"draft",values,scheduledAt,createdAt:now,updatedAt:now,approvalHistory:[],repeatOf:source.id};
    });
}
export function assertSchedule(values) {
    const error=validateSchedule(values);
    if(error) throw Error(error.message);
}
export function expired(post,now=Date.now()) {
    return Boolean(post.values?.expiresOn && post.values.expiresOn<dubaiToday(now));
}
/** A read-only, record-derived queue. Never reports an actual external attempt. */
export function queueState(post,paused,now=Date.now()) {
    if(post.status==="published")return "Saved published record";
    if(expired(post,now))return "Blocked: promotion expired";
    if(post.status==="failed")return "Failed record · review and resubmit";
    if(post.status==="pendingApproval"||post.status==="rejected")return "Awaiting manual approval";
    if(post.status==="draft")return "Draft";
    if(!["approved","scheduled"].includes(post.status))return "Unknown local status";
    if(paused)return "Paused (local preference)";
    if(post.values?.platforms?.includes("x"))return "X requires manual / authorized paid integration";
    if(post.status==="scheduled"&&Date.parse(post.scheduledAt)<=now)return "Schedule passed · not published";
    return "Approved · publishing worker not connected";
}
export function campaignGroups(posts) {
    const groups=new Map();
    for(const p of posts){
        const name=p.values?.campaign?.trim();if(!name)continue;
        if(!groups.has(name))groups.set(name,{name,posts:[]});
        groups.get(name).posts.push(p);
    }
    return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(g=>({...g,platforms:[...new Set(g.posts.flatMap(p=>p.values?.platforms||[]))].map(id=>PLATFORM_LABELS[id]||id),pending:g.posts.filter(p=>p.status==="pendingApproval").length,scheduled:g.posts.filter(p=>displayStatus(p)==="scheduled").length,published:g.posts.filter(p=>displayStatus(p)==="published").length}));
}

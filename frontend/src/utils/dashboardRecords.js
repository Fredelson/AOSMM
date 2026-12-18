/** Dashboard projections are computed from the original stored records.
 * No generated posts, synthetic engagement or growth statistics.
 */
import { calendarEvents } from "./calendarEvents";
import { getContentTypeLabel } from "../constants/contentTypes";
import { dubaiToday } from "./scheduleUtils";
import { labels } from "./postWorkflow";
export function dashboardMetrics(posts, ready = true) {
    return [
        ["scheduled","Scheduled","calendar","Saved scheduled records"],
        ["published","Published","send","Saved published records"],
        ["draft","Drafts","file-text","In progress"],
        ["failed","Failed","triangle-alert","Needs attention"],
    ].map(([id,title,icon,description]) => ({
        id,title,icon,description,value:ready ? posts.filter(p => p.status === id).length : "—",
        color: id === "failed" ? "#B42318" : "#B98A2D",
        background: id === "failed" ? "#FCE8DF" : "#FFF4D9",
        route: "/manage-posts?status=" + id,
    }));
}
export function plannerRecords(posts) {
    const byId = new Map(posts.map(p => [p.id,p]));
    return calendarEvents(posts).map(event => {
        const post = byId.get(event.id);
        const values = post.values || {};
        return {
            id: post.id, title: values.title || "Untitled draft", description: values.caption || "",
            caption: values.caption || "", media: values.media?.[0], type: getContentTypeLabel(values.contentType),
            status: post.status, platforms: [...new Set(values.platforms || [])],
            date: event.start.slice(0,10), time: event.start.slice(11,16),
        };
    }).sort((a,b) => (a.date+a.time).localeCompare(b.date+b.time));
}
export function timelineRecords(planner, now = Date.now()) {
    return planner.filter(p => p.date === dubaiToday(now)).map(p => ({ ...p, status: labels[p.status] || "Unknown" }));
}
// State-driven local notices, not imaginary publishing events.
export function recordNotices(posts, settings, now = Date.now()) {
    return posts.flatMap(p => {
        const date = Date.parse(p.scheduledAt);
        const title = p.values?.title || "Untitled draft";
        const id = p.id + ":" + p.status + ":" + (p.updatedAt || p.createdAt);
        const time = p.updatedAt || p.createdAt;
        if (settings.approvalAlerts && p.status === "pendingApproval") return [{id,title:"Content awaiting approval",message:title,time,type:"warning",path:"/approval-center?postId="+encodeURIComponent(p.id)}];
        if (settings.failureAlerts && p.status === "failed") return [{id,title:"Saved failed record",message:title,time,type:"warning",path:"/manage-posts?postId="+encodeURIComponent(p.id)}];
        if (settings.reminders && p.status === "scheduled" && Number.isFinite(date) && (date <= now + 86400000)) return [{id,title:date <= now ? "Schedule time passed" : "Upcoming schedule",message:title,time,type:"info",path:"/manage-posts?postId="+encodeURIComponent(p.id)}];
        return [];
    }).sort((a,b) => String(b.time).localeCompare(String(a.time)));
}

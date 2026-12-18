/** Read-only analytics. Dates use Dubai wall-clock days; decisions use their own timestamps. */
export function day(value) {
    const ms = typeof value === 'number' ? value : Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms + 14400000).toISOString().slice(0,10) : '';
}
export const statusLabels = {draft:'Draft',pendingApproval:'Pending approval',approved:'Approved',rejected:'Rejected',scheduled:'Scheduled',published:'Published',failed:'Failed'};
import { PLATFORM_LABELS } from '../constants/platforms';
export const platformLabels = PLATFORM_LABELS;
export function summarize(posts, from, to, platform) {
    const inRange = value => { const date = day(value); return Boolean(date && (!from || date >= from) && (!to || date <= to)); };
    const eligible = posts.filter(p => platform === 'all' || p.values?.platforms?.includes(platform));
    const rows = eligible.filter(p => inRange(p.createdAt));
    const decisions = eligible.flatMap(p => (Array.isArray(p.approvalHistory) ? p.approvalHistory : []).filter(e => ['approve','reject'].includes(e.action) && inRange(e.at)).map(e => ({...e, title:p.values?.title || 'Untitled', id:p.id})));
    const approved = decisions.filter(e => e.action === 'approve').length;
    const distribution = (labels, count) => Object.entries(labels).map(([id,name]) => ({name,value:count(id)}));
    const statuses = distribution({...statusLabels,unknown:'Unknown'}, id => rows.filter(p => id === 'unknown' ? !Object.hasOwn(statusLabels,p.status) : p.status === id).length);
    const platforms = distribution(platformLabels,id => rows.filter(p => p.values?.platforms?.includes(id)).length);
    const types = distribution({post:'Post',story:'My Day / Story',reel:'Reel',unknown:'Unknown'},id => rows.filter(p => id === 'unknown' ? !['post','story','reel'].includes(p.values?.contentType) : p.values?.contentType === id).length);
    const trend = new Map();
    for (const p of rows) { const date = day(p.createdAt); trend.set(date,(trend.get(date)||0)+1); }
    return {rows,decisions,approved,rejected:decisions.length-approved,rate:decisions.length ? approved/decisions.length*100 : null,statuses,platforms,types,trend:[...trend].sort(([a],[b])=>a.localeCompare(b)).map(([date,count])=>({date,count}))};
}
/** Escape CSV fields and neutralize spreadsheet formula injection. */
export function csv(rows) {
    return '\uFEFF'+rows.map(row=>row.map(value=>{let s=String(value??''); if (/^[\s]*[=+\-@]|^[\t\r\n]/.test(s)) s="'"+s; return '"'+s.replaceAll('"','""')+'"';}).join(',')).join('\r\n');
}

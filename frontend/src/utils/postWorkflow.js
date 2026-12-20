/** Shared local approval rules; never claim actual publishing. */
import { createContentSchema } from "../schemas/createContentSchema";
import { scheduleInstant, validateSchedule } from "./scheduleUtils";
export const labels = {draft:"Draft",pendingApproval:"Pending approval",approved:"Approved",rejected:"Rejected",scheduled:"Scheduled",published:"Published",failed:"Failed",partiallyPublished:"Partially published",manualPublished:"Manually reported",publicationUncertain:"Needs verification",publishing:"Publishing",partiallyManual:"Partially reported",publicationBlocked:"Publishing blocked"};
// Keep the workflow status for approval and mutation rules.
export const displayStatus = p => p.displayStatus || p.status;
export const editable = p => p.canEdit!==false && ["draft","pendingApproval","approved","scheduled","rejected","failed"].includes(p.status);
// A monotonic timestamp is also the optimistic concurrency token.
export function nextPostTimestamp(post) {
    const previous = Date.parse(post?.updatedAt);
    return new Date(Math.max(Date.now(),Number.isFinite(previous) ? previous+1 : 0)).toISOString();
}
export function transition(p, action, values) {
    const now = nextPostTimestamp(p);
    if (!editable(p)) throw new Error("Published or unknown posts are protected.");
    if (action === "delete") return null;
    // Record decisions in the same atomic transaction as the status change.
    const decision = (status, reason = "") => ({...p, status, updatedAt: now,
        approvalHistory: [...(p.approvalHistory || []), {action, at: now, reason, from: p.status, to: status}]});
    if (action === "reject" && p.status === "pendingApproval") {
        const reason = String(values?.rejectionReason || "").trim();
        if (!reason || reason.length > 1000) throw new Error("Enter a rejection reason (1–1000 characters).");
        return decision("rejected", reason);
    }
    if (action === "approve" && p.status === "pendingApproval") {
        createContentSchema.parse(p.values);
        const instant = p.values.scheduleMode === "later" ? scheduleInstant(p.values.scheduleDate, p.values.scheduleTime) : null;
        return {...decision(instant === null ? "approved" : "scheduled"), scheduledAt: instant === null ? null : new Date(instant).toISOString()};
    }
    if (action === "submit" && ["draft","rejected","failed"].includes(p.status)) {
        createContentSchema.parse(p.values);
        const instant = p.values.scheduleMode === "later" ? scheduleInstant(p.values.scheduleDate, p.values.scheduleTime) : null;
        return {...decision("pendingApproval"),scheduledAt:instant === null ? null : new Date(instant).toISOString()};
    }
    if (action === "bulkSchedule") {
        if (!["draft","pendingApproval","approved","scheduled","rejected","failed"].includes(p.status)) throw Error("Cannot schedule this record.");
        const slot=values?.slots?.[p.id];
        if(!slot) throw Error("Schedule missing for selected post.");
        const merged={...p.values,scheduleMode:"later",scheduleDate:slot.scheduleDate,scheduleTime:slot.scheduleTime};
        const error=validateSchedule(merged);if(error)throw Error(error.message);
        const data=createContentSchema.parse(merged);
        return {...decision(p.status==="draft"?"draft":"pendingApproval"),values:data,scheduledAt:new Date(scheduleInstant(slot.scheduleDate,slot.scheduleTime)).toISOString()};
    }
    if (action === "edit") {
        // Incomplete drafts can still be edited; submission always validates the full form.
        const merged = {...p.values,...values};
        delete merged.rejectionReason;
        const data = p.status === "draft" ? merged : createContentSchema.parse(merged);
        if (p.status === "draft" && (typeof data.title !== "string" || data.title.length > 100 || (data.caption || "").length > 5000)) throw new Error("Title or caption exceeds the allowed length.");
        const instant = data.scheduleMode === "later" ? scheduleInstant(data.scheduleDate,data.scheduleTime) : null;
        return {...decision(p.status === "draft" ? "draft" : "pendingApproval"),values:data,scheduledAt:instant === null ? null : new Date(instant).toISOString(),updatedAt:now};
    }
    throw new Error("Action not allowed for this status.");
}

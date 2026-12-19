/** All post mutations share one serialized, durable repository.
 * Existing IndexedDB names, IDs, values, files and history are preserved.
 */
import { create } from "zustand";
import { createSqlPostStore } from "./sqlWorkspaceStores";
import { readPosts, writePost, updatePostSchedule, mutatePosts, insertRepeats } from "../utils/postDatabase";
import { createContentSchema } from "../schemas/createContentSchema";
import { recurrenceRecords, assertSchedule } from "../utils/planning";
import { scheduleInstant } from "../utils/scheduleUtils";
import { transition, nextPostTimestamp } from "../utils/postWorkflow";
import { announce } from "../utils/localSync";

import { authorizeLocalReview } from "../auth/session";
let queue = Promise.resolve();
function serialize(operation) {
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
}
export const createPostStore = (authorize=authorizeLocalReview) => create((set) => {
    // Reads are serialized with writes, so late loads cannot overwrite new state.
    async function refresh() {
        try {
            const posts = await readPosts();
            set({ posts, status: "ready", error: "" });
            return posts;
        } catch (error) {
            set({ status: "error", error: error?.message || "Unable to load saved posts." });
            throw error;
        }
    }
    async function committed() {
        announce("posts");
        await refresh().catch(() => {});
    }
    return {
        posts: [], status: "loading", error: "",
        load: () => serialize(refresh),
        // Mutations always use the original record as optimistic concurrency token.
        mutate: (expected, action, values) => serialize(async () => {
            if (!expected.length) throw new Error("Select at least one post.");
            // Prevalidate all selected records before asking the API for administrator approval.
            // IndexedDB still checks optimistic concurrency atomically when saving.
            const review=["approve","reject"].includes(action);
            let receipts=[];
            if(review){
                for(const post of expected)transition(post,action,values);
                receipts=await authorize(expected,action,values);
                if(!Array.isArray(receipts)||receipts.length!==expected.length||receipts.some(r=>!r.id||!r.fingerprint))throw Error("Missing administrator decision receipt.");
            }
            const changed = new Map();
            await mutatePosts(expected, current => {
                const next = transition(current, action, values);
                if(review&&next)next.approvalHistory.at(-1).serverReceipt=receipts[expected.findIndex(p=>p.id===current.id)];
                changed.set(current.id,next);
                return next;
            });
            set(state => ({posts:state.posts.flatMap(p=>changed.has(p.id) ? (changed.get(p.id) ? [changed.get(p.id)] : []) : [p])}));
            await committed();
        }),
        repeat: (expected,date,time,count,interval) => serialize(async()=>{
            const records=recurrenceRecords(expected,date,time,count,interval);
            await insertRepeats(expected,records);
            set(state=>({posts:[...state.posts,...records]}));
            await committed();return records;
        }),
        reschedule: (expected, date, time) => serialize(async () => {
            const post = await updatePostSchedule(expected.id, expected, current => {
                const instant = scheduleInstant(date, time);
                if (instant === null || instant <= Date.now()) throw new Error("Choose a future Dubai publishing time.");
                if (!["draft", "pendingApproval", "approved", "scheduled"].includes(current.status)) throw new Error("This post cannot be rescheduled.");
                assertSchedule({...current.values,scheduleMode:"later",scheduleDate:date,scheduleTime:time});
                const status = current.status === "draft" ? "draft" : "pendingApproval";
                const now = nextPostTimestamp(current);
                return { ...current, status, approvalHistory: [...(current.approvalHistory || []), { action: "reschedule", at: now, from: current.status, to: status, reason: "" }],
                    scheduledAt: new Date(instant).toISOString(), updatedAt: now,
                    values: { ...current.values, scheduleMode: "later", scheduleDate: date, scheduleTime: time } };
            });
            set(state => ({posts:[...state.posts.filter(p=>p.id!==post.id),post]}));
            await committed();
            return post;
        }),
        save: (values, status, expected = null) => serialize(async () => {
            // Neither creation nor editing may grant approval or mark content published.
            if (!["draft", "pendingApproval"].includes(status)) throw new Error("New content must pass manual approval.");
            const data = status === "pendingApproval" ? createContentSchema.parse(values) : values;
            const now = new Date().toISOString();
            const instant = data.scheduleMode === "later" ? scheduleInstant(data.scheduleDate, data.scheduleTime) : null;
            const fields = {
                status, values: { ...data, media: [...data.media], platforms: [...data.platforms] },
                updatedAt: now, scheduledAt: instant === null ? null : new Date(instant).toISOString(),
            };
            let post;
            if (expected) {
                // Never recreate a deleted draft or overwrite another tab's decision.
                if (typeof expected !== "object" || !expected.id) throw new Error("Reload the draft before saving.");
                post = await updatePostSchedule(expected.id, expected, current => {
                    if (current.status !== "draft") throw new Error("Only drafts can be edited in the wizard.");
                    const history = current.approvalHistory || [];
                    const updatedAt = nextPostTimestamp(current);
                    return { ...current, ...fields, updatedAt, approvalHistory: status === "pendingApproval"
                        ? [...history, { action: "submit", at: updatedAt, from: "draft", to: status, reason: "" }] : history };
                });
            } else {
                post = { id: crypto.randomUUID(), ...fields, createdAt: now, approvalHistory: status === "pendingApproval"
                    ? [{ action: "submit", at: now, from: "draft", to: status, reason: "" }] : [] };
                await writePost(post);
            }
            set(state => ({posts:[...state.posts.filter(p=>p.id!==post.id),post]}));
            await committed();
            return post;
        }),
    };
});
// Legacy factory above is retained only for migration regression tests.
const usePostStore=createSqlPostStore();
export default usePostStore;

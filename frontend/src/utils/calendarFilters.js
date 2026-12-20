/** Step 8.7: pure, read-only filters for saved posts. */
import { displayStatus } from "./postWorkflow";
export const DEFAULT_FILTERS = Object.freeze({ platform: "all", contentType: "all", status: "all", search: "" });

// Count active criteria, ignoring whitespace-only searches.
export function activeFilterCount(filters) {
    return [filters.platform !== "all", filters.contentType !== "all", filters.status !== "all", Boolean(filters.search.trim())].filter(Boolean).length;
}

// All selected criteria must match; a multi-platform post is counted once.
export function filterCalendarPosts(posts, filters) {
    const query = filters.search.trim().toLowerCase();
    return posts.filter(post => {
        const values = post.values || {};
        return (filters.platform === "all" || (values.platforms || []).includes(filters.platform))
            && (filters.contentType === "all" || values.contentType === filters.contentType)
            && (filters.status === "all" || displayStatus(post) === filters.status)
            && (!query || [values.title || "Untitled draft", values.caption,values.campaign,...Object.values(values.platformCaptions||{})].some(value => String(value || "").toLowerCase().includes(query)));
    });
}

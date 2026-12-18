/** Convert real UTC publishing instants to Dubai wall-clock coordinates for the UTC calendar engine. */
export function calendarEvents(posts) {
    return posts.flatMap(post => {
        if (!post.scheduledAt) return [];
        const instant = Date.parse(post.scheduledAt);
        if (!Number.isFinite(instant)) return [];
        // Dubai uses UTC+04:00 year-round. This shifted value is for display only.
        const start = new Date(instant + 4 * 60 * 60 * 1000).toISOString();
        const status = post.status === "pendingApproval" ? "Pending approval" : post.status;
        return [{ id: post.id, start, allDay: false,
            // Only editable workflow states may move.
            startEditable: ["draft", "pendingApproval", "approved", "scheduled"].includes(post.status),
            durationEditable: false,
            title: `${post.values?.title || "Untitled draft"} · ${status}`,
            // Retain actual saved media and platforms for the visual event renderer.
            extendedProps: { postId: post.id, status: post.status,
                contentTitle: post.values?.title || "Untitled draft",
                media: post.values?.media || [], platforms: post.values?.platforms || [],
                contentType: post.values?.contentType },
            backgroundColor: post.status === "draft" ? "#64748B" : "#B8962E",
            borderColor: "transparent", textColor: "#FFFFFF" }];
    });
}

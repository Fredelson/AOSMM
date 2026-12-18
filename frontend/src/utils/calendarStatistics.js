/** Step 8.11: read-only monthly counts from Dubai wall-clock calendar events. */
export const SUMMARY_PLATFORMS = [
    { id: "facebook", name: "Facebook", color: "#1877F2" },
    { id: "instagram", name: "Instagram", color: "#E1306C" },
    { id: "tiktok", name: "TikTok", color: "#171717" },
];

export function calendarStatistics(events, monthKey) {
    // Calendar event starts already represent Dubai wall time. Never shift again.
    const unique = new Map();
    for (const event of events) {
        if (typeof event.start !== "string" || event.start.slice(0, 7) !== monthKey) continue;
        const id = event.extendedProps?.postId ?? event.id;
        if (id == null) continue;
        if (!unique.has(id)) unique.set(id, new Set());
        const platforms = event.extendedProps?.platforms;
        if (Array.isArray(platforms)) for (const platform of platforms) unique.get(id).add(platform);
    }
    // Count each supported platform once per post, even with duplicate IDs.
    const data = SUMMARY_PLATFORMS.map(platform => ({ ...platform,
        count: [...unique.values()].filter(ids => ids.has(platform.id)).length,
    }));
    const placements = data.reduce((sum, item) => sum + item.count, 0);
    return { uniquePosts: unique.size, placements, data: data.map(item => ({ ...item,
        percentage: placements ? item.count / placements * 100 : 0,
    })) };
}

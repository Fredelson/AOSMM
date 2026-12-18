/**
 * AOSMM Planner Day
 *
 * Represents a single calendar day.
 *
 * Features:
 * - Current-day highlighting
 * - Multiple posts per day
 * - Empty-day state
 * - Week and month layouts
 */

import {
    Box,
    Stack,
    Typography,
} from "@mui/material";

import {
    CalendarPlus,
} from "lucide-react";

import PlannerPostCard from
    "./PlannerPostCard";

import {
    isToday,
} from "../../utils/dateUtils";

/**
 * Render a single planner day.
 */
function PlannerDay({
    date,
    posts = [],
    onSelectPost,
    compact = false,
    outsideMonth = false,
}) {
    // Highlight the current Dubai date
    const today = isToday(date);

    return (
        <Box
            sx={{
                minWidth: 0,

                height: "100%",

                p: compact ? 0.5 : 0.25,

                borderRadius: "10px",

                border: "1px solid",

                borderColor: today
                    ? "#E9D3A2"
                    : "transparent",

                backgroundColor: today
                    ? "#FFFBF1"
                    : "transparent",

                opacity: outsideMonth
                    ? 0.5
                    : 1,
            }}
        >
            {/* Day heading */}
            <Stack

                spacing={0.25}

                sx={{ alignItems: compact ? "flex-start" : "center", 
                    p: 1,

                    mb: 0.75,

                    minHeight: compact ? 30 : 48, // Equal weekly headings

                    borderRadius: "8px",

                    backgroundColor: today
                        ? "#FCEAC5"
                        : "transparent",
                }}
            >
                {/* Weekday name or month day number */}
                <Typography
                    sx={{
                        fontSize: "0.8rem",

                        fontWeight: 700,

                        color: today
                            ? "#8B6118"
                            : "#101828",
                    }}
                >
                    {compact
                        ? date.format("D")
                        : date.format("ddd")}
                </Typography>

                {/* Date label in weekly view */}
                {!compact && (
                    <Typography
                        sx={{
                            fontSize: "0.75rem",

                            color: today
                                ? "#8B6118"
                                : "#475569",
                        }}
                    >
                        {date.format("MMM D")}
                    </Typography>
                )}
            </Stack>

            {/* Render posts assigned to this day */}
            {posts.length > 0 ? (
                <Stack spacing={1}>
                    {posts.map((post) => (
                        <PlannerPostCard
                            key={post.id}

                            post={post}

                            compact={compact}

                            onSelect={onSelectPost}
                        />
                    ))}
                </Stack>
            ) : (
                // Empty-day placeholder
                <Stack

                    spacing={0.75}

                    sx={{ alignItems: "center", justifyContent: "center", 
                        minHeight: compact ? 55 : 180,

                        p: 0.75,

                        border: "1px dashed #E2E8F0",

                        borderRadius: "8px",

                        color: "#94A3B8",
                    }}
                >
                    {!compact && (
                        <CalendarPlus size={22} />
                    )}

                    <Typography
                        sx={{
                            fontSize: "0.65rem",

                            textAlign: "center",
                        }}
                    >
                        No posts
                    </Typography>
                </Stack>
            )}
        </Box>
    );
}

export default PlannerDay;

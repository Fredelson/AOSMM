/**
 * AOSMM Content Planner
 *
 * Main controller for the dashboard's
 * visual content planning module.
 *
 * Features:
 * - Dynamic weekly calendar
 * - Monthly calendar
 * - Previous and next period navigation
 * - Return to today
 * - Group posts by publishing date
 * - Multiple posts per day
 * - Post preview dialog
 * - Responsive horizontal scrolling
 */

import {
    useMemo,
    useState,
} from "react";

import {
    Box,
    Stack,
    Typography,
} from "@mui/material";

// Import planner components
import PlannerHeader from "./PlannerHeader";
import PlannerDay from "./PlannerDay";
import CalendarPostDetailsDialog from "../calendar/CalendarPostDetailsDialog";
import usePostStore from "../../stores/usePostStore";
import { Button } from "@mui/material";
import { useNavigate } from "react-router-dom";

// Import centralized date utilities
import {
    getToday,
    getWeekDays,
    getMonthDays,
    formatDateKey,
} from "../../utils/dateUtils";

/**
 * Weekday headings for monthly view.
 */
const WEEKDAY_LABELS = [
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun",
];

/**
 * Main Content Planner component.
 */
function ContentPlanner({
    posts = [],
}) {
    // Currently selected calendar date
    const [currentDate, setCurrentDate] =
        useState(() => getToday());

    // Current calendar view
    const [view, setView] =
        useState("week");

    // Currently selected post for preview
    const [selectedPostId, setSelectedPostId] = useState(null);
    const selectedPost = usePostStore(s => s.posts.find(p => p.id === selectedPostId));
    const navigate = useNavigate();

    /**
     * Generate the calendar days whenever
     * the selected date or view changes.
     */
    const calendarDays = useMemo(() => {
        return view === "week"
            ? getWeekDays(currentDate)
            : getMonthDays(currentDate);
    }, [currentDate, view]);

    /**
     * Group posts by publishing date.
     *
     * Example:
     *
     * {
     *   "2026-12-16": [post1, post2],
     *   "2026-12-17": [post3]
     * }
     */
    const postsByDate = useMemo(() => {
        const groupedPosts = {};

        posts.forEach((post) => {
            // Skip posts without a publishing date
            if (!post.date) {
                return;
            }

            const dateKey = formatDateKey(post.date);

            // Skip invalid date records
            if (dateKey === "Invalid Date") {
                return;
            }

            if (!groupedPosts[dateKey]) {
                groupedPosts[dateKey] = [];
            }

            groupedPosts[dateKey].push(post);
        });

        // Sort each day's posts by publishing time
        Object.values(groupedPosts).forEach(
            (dailyPosts) => {
                dailyPosts.sort((first, second) =>
                    (first.time || "").localeCompare(
                        second.time || ""
                    )
                );
            }
        );

        return groupedPosts;
    }, [posts]);

    /**
     * Count the posts visible in the
     * selected calendar period.
     */
    const visiblePostCount = useMemo(() => {
        return calendarDays.reduce(
            (total, date) => {
                // Exclude adjacent months from
                // the monthly post count
                if (
                    view === "month" &&
                    !date.isSame(currentDate, "month")
                ) {
                    return total;
                }

                const dateKey = formatDateKey(date);

                return total +
                    (postsByDate[dateKey]?.length || 0);
            },
            0
        );
    }, [
        calendarDays,
        postsByDate,
        currentDate,
        view,
    ]);

    /**
     * Navigate to the previous week or month.
     */
    const handlePrevious = () => {
        setCurrentDate((previousDate) =>
            previousDate.subtract(
                1,
                view === "week" ? "week" : "month"
            )
        );
    };

    /**
     * Navigate to the next week or month.
     */
    const handleNext = () => {
        setCurrentDate((previousDate) =>
            previousDate.add(
                1,
                view === "week" ? "week" : "month"
            )
        );
    };

    /**
     * Return to the current Dubai date.
     */
    const handleToday = () => {
        setCurrentDate(getToday());
    };

    /**
     * Change the calendar display mode.
     */
    const handleViewChange = (newView) => {
        setView(newView);
    };

    /**
     * Open the selected post preview.
     */
    const handleSelectPost = (post) => {
        setSelectedPostId(post.id);
    };

    /**
     * Close the post preview dialog.
     */
    const handleClosePreview = () => {
        setSelectedPostId(null);
    };

    return (
        <Box
            sx={{
                width: "100%",
                minWidth: 0,
            }}
        >
            {/* ================================
                PLANNER NAVIGATION
            ================================ */}

            <PlannerHeader
                currentDate={currentDate}

                view={view}

                onPrevious={handlePrevious}

                onNext={handleNext}

                onToday={handleToday}

                onViewChange={handleViewChange}
            />

            {/* ================================
                SCROLLABLE CALENDAR CONTAINER
            ================================ */}

            <Box
                sx={{
                    width: "100%",

                    overflowX: "auto",

                    pb: 0.75,

                    // Custom scrollbar appearance
                    "&::-webkit-scrollbar": {
                        height: "6px",
                    },

                    "&::-webkit-scrollbar-track": {
                        backgroundColor: "#F1F5F9",

                        borderRadius: "10px",
                    },

                    "&::-webkit-scrollbar-thumb": {
                        backgroundColor: "#CBD5E1",

                        borderRadius: "10px",
                    },
                }}
            >
                <Box
                    sx={{
                        // Prevent flyer cards from
                        // becoming too narrow
                        minWidth:
                            view === "week"
                                ? 770
                                : 630,
                    }}
                >
                    {/* Monthly weekday headings */}
                    {view === "month" && (
                        <Box
                            sx={{
                                display: "grid",

                                gridTemplateColumns:
                                    "repeat(7, minmax(0, 1fr))",

                                gap: 0.75,

                                mb: 1,
                            }}
                        >
                            {WEEKDAY_LABELS.map(
                                (day) => (
                                    <Typography
                                        key={day}

                                        sx={{
                                            textAlign: "center",

                                            fontSize: "0.75rem",

                                            fontWeight: 700,

                                            color: "#475569",

                                            py: 1,
                                        }}
                                    >
                                        {day}
                                    </Typography>
                                )
                            )}
                        </Box>
                    )}

                    {/* Calendar day grid */}
                    <Box
                        sx={{
                            display: "grid",

                            gridTemplateColumns:
                                "repeat(7, minmax(0, 1fr))",

                            gap:
                                view === "week"
                                    ? 0.5
                                    : 0.75,

                            alignItems: "stretch",
                        }}
                    >
                        {calendarDays.map((date) => {
                            const dateKey =
                                formatDateKey(date);

                            const dailyPosts =
                                postsByDate[dateKey] || [];

                            return (
                                <Box
                                    key={dateKey}

                                    sx={{
                                        minWidth: 0,

                                        borderRight:
                                            view === "week"
                                                ? "1px solid #F1F5F9"
                                                : "none",

                                        border:
                                            view === "month"
                                                ? "1px solid #E8EAED"
                                                : undefined,

                                        borderRadius:
                                            view === "month"
                                                ? "9px"
                                                : 0,

                                        "&:last-child": {
                                            borderRight:
                                                view === "week"
                                                    ? "none"
                                                    : undefined,
                                        },
                                    }}
                                >
                                    <PlannerDay
                                        date={date}

                                        posts={dailyPosts}

                                        compact={
                                            view === "month"
                                        }

                                        outsideMonth={
                                            view === "month" &&
                                            !date.isSame(
                                                currentDate,
                                                "month"
                                            )
                                        }

                                        onSelectPost={
                                            handleSelectPost
                                        }
                                    />
                                </Box>
                            );
                        })}
                    </Box>
                </Box>
            </Box>

            {/* ================================
                PLANNER FOOTER
            ================================ */}

            <Stack
                direction="row"
                useFlexGap

                sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1, 
                    width: "100%",
                    mt: 1.5,

                    pt: 1.5,

                    borderTop: "1px solid #F1F5F9",
                }}
            >
                <Typography
                    variant="caption"
                    color="text.secondary"
                >
                    {visiblePostCount}{" "}
                    {visiblePostCount === 1
                        ? "post"
                        : "posts"}{" "}
                    in this {view}
                </Typography>

                <Typography
                    variant="caption"
                    color="text.secondary"
                >
                    Dubai time (UTC+4)
                </Typography>
            </Stack>

            {/* ================================
                POST PREVIEW DIALOG
            ================================ */}

            <CalendarPostDetailsDialog
                open={Boolean(selectedPost)}

                post={selectedPost}

                onClose={handleClosePreview}
                extraAction={selectedPost && <Button onClick={() => navigate("/manage-posts?postId="+encodeURIComponent(selectedPost.id))}>Manage post</Button>}
            />
        </Box>
    );
}

export default ContentPlanner;

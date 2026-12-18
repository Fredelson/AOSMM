
/**
 * AOSMM StatCard Component
 *
 * Reusable dashboard statistics card.
 *
 * Features:
 * - Dynamic icons
 * - Dynamic statistics
 * - Trend indicators
 * - Custom icon colors
 * - Hover animation
 * - Clickable navigation
 * - Responsive layout
 */

import {
    Box,
    Paper,
    Stack,
    Typography,
} from "@mui/material";

import {
    CalendarDays,
    Send,
    FileText,
    TriangleAlert,
    ArrowUp,
    ArrowDown,
    BarChart3,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import {
    DASHBOARD_CONFIG,
} from "../../constants/dashboard";

/**
 * Map sample data icon names to Lucide components.
 *
 * Keeping the icon mapping here allows our sample
 * data and future API responses to remain independent
 * of React components.
 */
const ICON_MAP = {
    calendar: CalendarDays,
    send: Send,
    "file-text": FileText,
    "triangle-alert": TriangleAlert,
};

/**
 * Reusable statistics card.
 *
 * @param {Object} stat - Statistics card data
 */
function StatCard({ stat }) {
    // React Router navigation
    const navigate = useNavigate();

    // Retrieve the appropriate icon
    const Icon = ICON_MAP[stat.icon] || BarChart3;

    // Determine whether the card has trend data
    const hasTrend =
        typeof stat.trend === "number" &&
        (
            stat.trendDirection === "up" ||
            stat.trendDirection === "down"
        );

    // Determine the trend direction icon
    const TrendIcon =
        stat.trendDirection === "down"
            ? ArrowDown
            : ArrowUp;

    // Determine whether the trend is positive
    const trendColor = stat.trendPositive
        ? "#16A34A"
        : "#DC2626";

    // Format the trend percentage
    const trendValue =
        stat.trendDirection === "down"
            ? `-${Math.abs(stat.trend)}%`
            : `+${Math.abs(stat.trend)}%`;

    /**
     * Navigate to the corresponding module.
     */
    const handleClick = () => {
        if (stat.route) {
            navigate(stat.route);
        }
    };

    return (
        <Paper
            // Use a semantic button for clickable cards
            component={stat.route ? "button" : "div"}

            // Prevent accidental form submission
            type={stat.route ? "button" : undefined}

            elevation={0}

            onClick={
                stat.route ? handleClick : undefined
            }

            sx={{
                // Card dimensions
                width: "100%",
                minWidth: 0,
                minHeight: 122,

                // Card spacing
                p: {
                    xs: 2,
                    xl: 2.5,
                },

                // Reset native button appearance
                appearance: "none",
                fontFamily: "inherit",
                textAlign: "left",

                // Card appearance
                backgroundColor:
                    DASHBOARD_CONFIG.cardBackground,

                border: "1px solid",
                borderColor:
                    DASHBOARD_CONFIG.cardBorder,

                borderRadius:
                    DASHBOARD_CONFIG.cardRadius,

                boxShadow:
                    DASHBOARD_CONFIG.cardShadow,

                // Interactive appearance
                cursor: stat.route
                    ? "pointer"
                    : "default",

                // Smooth hover transition
                transition:
                    "transform 180ms ease, " +
                    "box-shadow 180ms ease, " +
                    "border-color 180ms ease",

                // Hover effect
                "&:hover": stat.route
                    ? {
                        transform: "translateY(-3px)",

                        borderColor:
                            DASHBOARD_CONFIG.gold,

                        boxShadow:
                            "0 8px 24px rgba(15, 23, 42, 0.09)",
                    }
                    : {},

                // Keyboard accessibility
                "&:focus-visible": {
                    outline: "3px solid #D4AF37",
                    outlineOffset: "3px",
                },

                // Respect reduced motion preferences
                "@media (prefers-reduced-motion: reduce)": {
                    transition: "none",

                    "&:hover": {
                        transform: "none",
                    },
                },
            }}
        >
            <Stack
                direction="row"
                spacing={{
                    xs: 1.5,
                    xl: 2,
                }} sx={{ alignItems: "flex-start" }}> 
                {/* ============================
                    STATISTICS ICON
                ============================ */}

                <Box
                    sx={{
                        width: {
                            xs: 48,
                            xl: 58,
                        },

                        height: {
                            xs: 48,
                            xl: 58,
                        },

                        flexShrink: 0,

                        borderRadius: "50%",

                        backgroundColor:
                            stat.background ||
                            DASHBOARD_CONFIG.goldLight,

                        color:
                            stat.color ||
                            DASHBOARD_CONFIG.gold,

                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <Icon
                        size={29}
                        strokeWidth={1.8}
                        aria-hidden="true"
                    />
                </Box>

                {/* ============================
                    STATISTICS INFORMATION
                ============================ */}

                <Box
                    sx={{
                        flex: 1,
                        minWidth: 0,
                    }}
                >
                    {/* Statistics title */}
                    <Typography
                        component="span"
                        sx={{
                            display: "block",

                            fontSize: {
                                xs: "0.9rem",
                                xl: "1rem",
                            },

                            fontWeight: 700,

                            color:
                                DASHBOARD_CONFIG.textPrimary,

                            lineHeight: 1.4,
                        }}
                    >
                        {stat.title}
                    </Typography>

                    {/* Value and trend indicator */}
                    <Stack
                        direction="row"
                        sx={{ alignItems: "center", flexWrap: "wrap", gap: 1.25, 
                            mt: 0.25,
                        }}
                    >
                        {/* Statistics value */}
                        <Typography
                            component="span"
                            sx={{
                                fontSize: {
                                    xs: "1.8rem",
                                    xl: "2.1rem",
                                },

                                fontWeight: 750,

                                lineHeight: 1.25,

                                letterSpacing: "-0.8px",

                                fontVariantNumeric:
                                    "tabular-nums",

                                color:
                                    DASHBOARD_CONFIG.textPrimary,
                            }}
                        >
                            {stat.value}
                        </Typography>

                        {/* Optional trend indicator */}
                        {hasTrend && (
                            <Stack
                                component="span"
                                direction="row"
                                spacing={0.25}
                                sx={{ alignItems: "center", 
                                    color: trendColor,
                                }}
                            >
                                {/* Trend direction arrow */}
                                <TrendIcon
                                    size={16}
                                    strokeWidth={2.5}
                                    aria-hidden="true"
                                />

                                {/* Trend percentage */}
                                <Typography
                                    component="span"
                                    sx={{
                                        fontSize: "0.8rem",
                                        fontWeight: 600,
                                        color: trendColor,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    {trendValue}
                                </Typography>
                            </Stack>
                        )}
                    </Stack>

                    {/* Statistics description */}
                    <Typography
                        component="span"
                        sx={{
                            display: "block",

                            mt: 0.25,

                            fontSize: {
                                xs: "0.78rem",
                                xl: "0.875rem",
                            },

                            color:
                                DASHBOARD_CONFIG.textSecondary,

                            lineHeight: 1.5,
                        }}
                    >
                        {stat.description}
                    </Typography>
                </Box>
            </Stack>
        </Paper>
    );
}

export default StatCard;

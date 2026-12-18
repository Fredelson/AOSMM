/**
 * AOSMM - Quick Action Card
 *
 * Alpha Omega Social Media Marketing Manager
 *
 * Reusable dashboard action card.
 *
 * Features:
 *
 * - Dynamic icon
 * - Action title
 * - Action description
 * - Gold highlighted primary action
 * - Hover animation
 * - Keyboard accessibility
 * - Responsive layout
 * - Click handler
 *
 * Based on our original approved
 * AOSMM dashboard design.
 */

// ==========================================
// MATERIAL UI COMPONENTS
// ==========================================

import {
    Box,
    ButtonBase,
    Typography,
} from "@mui/material";

// ==========================================
// LUCIDE REACT ICONS
// ==========================================

import {
    CirclePlus,
    Sparkles,
    CalendarDays,
    Image,
    Zap,
} from "lucide-react";

// ==========================================
// CENTRALIZED DASHBOARD CONFIGURATION
// ==========================================

import {
    DASHBOARD_CONFIG,
} from "../../constants/dashboard";

// ==========================================
// QUICK ACTION ICON CONFIGURATION
// ==========================================

/**
 * Maps icon identifiers from our data file
 * to actual Lucide React components.
 *
 * This prevents the data file from being
 * directly dependent on visual components.
 */

const actionIcons = {
    create: CirclePlus,
    ai: Sparkles,
    calendar: CalendarDays,
    media: Image,
};

// ==========================================
// MAIN QUICK ACTION CARD COMPONENT
// ==========================================

/**
 * @param {Object} action
 * Quick action configuration object.
 *
 * @param {Function} onClick
 * Function executed when the card is clicked.
 */

export default function QuickActionCard({
    action,
    onClick,
}) {
    // Select the corresponding action icon.
    // Use Zap as a fallback for unknown icons.

    const ActionIcon =
        actionIcons[action.icon] || Zap;

    // Determine whether this is the
    // highlighted primary action.

    const isHighlighted =
        action.highlighted === true;

    // Use our centralized dashboard gold color.

    const gold = DASHBOARD_CONFIG.gold;

    return (
        <ButtonBase
            // Execute the parent click handler
            onClick={() => onClick?.(action)}

            // Accessible description for screen readers
            aria-label={
                `${action.title}: ${action.description}`
            }

            // Quick Action card styling
            sx={{
                // Occupy available grid space
                width: "100%",
                height: "100%",

                // Maintain consistent card height
                minHeight: 108,

                // Card layout
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                justifyContent: "flex-start",

                // Align all text to the left
                textAlign: "left",

                // Internal card spacing
                p: 1.75,

                // Rounded card corners
                borderRadius: "12px",

                // Card border
                border: "1px solid",

                borderColor: isHighlighted
                    ? "#E5CA86"
                    : "#E5E7EB",

                // Highlight Create Content
                // using a soft gold background
                backgroundColor: isHighlighted
                    ? "#FFF4DC"
                    : "#FFFFFF",

                // Subtle shadow based on
                // the approved dashboard design
                boxShadow:
                    "0 2px 5px rgba(15, 23, 42, 0.04)",

                // Prevent grid overflow
                minWidth: 0,

                // Interactive cursor
                cursor: "pointer",

                // Smooth hover animation
                transition: [
                    "background-color 0.2s ease",
                    "border-color 0.2s ease",
                    "box-shadow 0.2s ease",
                    "transform 0.2s ease",
                ].join(", "),

                // Hover appearance
                "&:hover": {
                    backgroundColor: "#FFF8E8",

                    borderColor: gold,

                    boxShadow:
                        "0 4px 12px rgba(181, 139, 39, 0.12)",

                    transform: "translateY(-2px)",
                },

                // Active click appearance
                "&:active": {
                    transform: "translateY(0)",
                },

                // Keyboard focus indicator
                "&.Mui-focusVisible": {
                    outline: `2px solid ${gold}`,

                    outlineOffset: 3,
                },

                // Respect reduced-motion preferences
                "@media (prefers-reduced-motion: reduce)": {
                    transition: "none",

                    "&:hover": {
                        transform: "none",
                    },
                },
            }}
        >
            {/* ==============================
                ACTION ICON
            ============================== */}

            <Box
                sx={{
                    display: "flex",

                    alignItems: "center",

                    justifyContent: "flex-start",

                    color: gold,

                    mb: 1,
                }}
            >
                <ActionIcon
                    size={27}

                    strokeWidth={1.8}

                    aria-hidden="true"
                />
            </Box>

            {/* ==============================
                ACTION TITLE
            ============================== */}

            <Typography
                component="span"

                sx={{
                    display: "block",

                    color: "text.primary",

                    fontSize: "0.875rem",

                    fontWeight: 700,

                    lineHeight: 1.4,

                    mb: 0.35,

                    overflowWrap: "anywhere",
                }}
            >
                {action.title}
            </Typography>

            {/* ==============================
                ACTION DESCRIPTION
            ============================== */}

            <Typography
                component="span"

                sx={{
                    display: "block",

                    color: "text.secondary",

                    fontSize: "0.75rem",

                    fontWeight: 400,

                    lineHeight: 1.5,

                    overflowWrap: "anywhere",
                }}
            >
                {action.description}
            </Typography>
        </ButtonBase>
    );
}
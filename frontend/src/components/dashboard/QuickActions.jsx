/**
 * AOSMM - Quick Actions
 *
 * Alpha Omega Social Media Marketing Manager
 *
 * Dashboard Quick Actions section.
 *
 * Displays the four primary actions from
 * our original approved dashboard design:
 *
 * 1. Create Content
 * 2. Generate with AI
 * 3. Schedule Post
 * 4. Upload Media
 *
 * Features:
 *
 * - Responsive grid layout
 * - Reusable action cards
 * - React Router navigation
 * - Centralized action configuration
 * - Optional navigation state
 *
 * Frontend only.
 */

// ==========================================
// MATERIAL UI COMPONENTS
// ==========================================

import {
    Box,
    Typography,
} from "@mui/material";

// ==========================================
// REACT ROUTER
// ==========================================

import {
    useNavigate,
} from "react-router-dom";

// ==========================================
// REUSABLE COMPONENTS
// ==========================================

import QuickActionCard from "./QuickActionCard";

// ==========================================
// QUICK ACTIONS DATA
// ==========================================

import {
    quickActionsData,
} from "../../data/quickActionsData";

// ==========================================
// MAIN QUICK ACTIONS COMPONENT
// ==========================================

/**
 * The actions prop allows other modules
 * to provide their own Quick Actions.
 *
 * By default, it uses the dashboard
 * Quick Actions configuration.
 */

export default function QuickActions({
    actions = quickActionsData,
}) {
    // Initialize React Router navigation.

    const navigate = useNavigate();

    /**
     * Handle Quick Action selection.
     *
     * Navigate to the appropriate page
     * and pass optional action information.
     *
     * Future modules can use this state
     * to automatically activate a specific
     * feature or open a dialog.
     */

    const handleActionClick = (action) => {
        // Prevent navigation when no route exists.

        if (!action.route) {
            return;
        }

        // Navigate to the selected module.

        navigate(action.route, {
            state: action.state || {},
        });
    };

    // Display an empty state if no actions
    // are available.

    if (actions.length === 0) {
        return (
            <Box
                sx={{
                    py: 3,

                    textAlign: "center",
                }}
            >
                <Typography
                    variant="body2"

                    color="text.secondary"
                >
                    No quick actions available.
                </Typography>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                // Use CSS Grid for responsive cards
                display: "grid",

                /**
                 * Automatically adjust the number
                 * of columns based on available
                 * container width.
                 *
                 * Wide container:
                 * Four cards in one row.
                 *
                 * Medium container:
                 * Two or three cards per row.
                 *
                 * Narrow container:
                 * One card per row.
                 */

                gridTemplateColumns:
                    "repeat(auto-fit, minmax(min(100%, 145px), 1fr))",

                // Consistent card spacing
                gap: 1.5,

                // Ensure cards have equal height
                alignItems: "stretch",

                // Prevent unwanted overflow
                width: "100%",

                minWidth: 0,
            }}
        >
            {/* ==============================
                RENDER QUICK ACTION CARDS
            ============================== */}

            {actions.map((action) => (
                <QuickActionCard
                    // Unique React identifier
                    key={action.id}

                    // Individual action configuration
                    action={action}

                    // Navigation click handler
                    onClick={handleActionClick}
                />
            ))}
        </Box>
    );
}
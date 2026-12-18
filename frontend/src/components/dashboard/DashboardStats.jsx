
/**
 * AOSMM Dashboard Statistics
 *
 * Displays a responsive collection of statistics cards.
 *
 * Desktop: 4 columns
 * Tablet: 2 columns
 * Mobile: 1 column
 */

import { Box } from "@mui/material";

import StatCard from "./StatCard";

import {
    DASHBOARD_CONFIG,
} from "../../constants/dashboard";

/**
 * Dashboard statistics container.
 *
 * @param {Array} stats - Array of statistics objects
 */
function DashboardStats({ stats = [] }) {
    return (
        <Box
            component="section"
            aria-label="Dashboard statistics"

            sx={{
                display: "grid",

                width: "100%",

                minWidth: 0,

                // Responsive grid layout
                gridTemplateColumns: {
                    // Mobile devices
                    xs: "minmax(0, 1fr)",

                    // Tablets
                    sm: "repeat(2, minmax(0, 1fr))",

                    // Desktop devices
                    lg: "repeat(4, minmax(0, 1fr))",
                },

                // Consistent spacing between cards
                gap: DASHBOARD_CONFIG.sectionGap,

                // Keep cards aligned
                alignItems: "stretch",
            }}
        >
            {/* Render a card for each statistics object */}
            {stats.map((stat) => (
                <StatCard
                    key={stat.id}
                    stat={stat}
                />
            ))}
        </Box>
    );
}

export default DashboardStats;

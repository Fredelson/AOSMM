/**
 * AOSMM Dashboard Section
 *
 * Shared card container for dashboard modules.
 *
 * Provides consistent:
 * - White background
 * - Border radius
 * - Card shadow
 * - Section heading
 * - Content spacing
 */

import {
    Box,
    Paper,
} from "@mui/material";

import SectionHeader from "../common/SectionHeader";

import { DASHBOARD_CONFIG } from "../../constants/dashboard";

function DashboardSection({
    title,
    subtitle,
    icon,
    action,
    children,
    sx = {},
    contentSx = {},
}) {
    return (
        <Paper
            component="section"
            elevation={0}
            sx={[
                {
                    minWidth: 0,

                    backgroundColor:
                        DASHBOARD_CONFIG.cardBackground,

                    border: "1px solid",
                    borderColor:
                        DASHBOARD_CONFIG.cardBorder,

                    borderRadius:
                        DASHBOARD_CONFIG.cardRadius,

                    boxShadow:
                        DASHBOARD_CONFIG.cardShadow,

                    p: {
                        xs: 2,
                        lg: 1.75, // Compact desktop card padding
                    },
                },

                // Additional section styles
                ...(Array.isArray(sx) ? sx : [sx]),
            ]}
        >
            {/* Optional section header */}
            {title && (
                <Box sx={{ mb: 1.5 }}>
                    <SectionHeader
                        icon={icon}
                        title={title}
                        subtitle={subtitle}
                        action={action}
                    />
                </Box>
            )}

            {/* Dynamic section content */}
            <Box
                sx={[
                    {
                        minWidth: 0,
                    },

                    // Additional content styles
                    ...(Array.isArray(contentSx)
                        ? contentSx
                        : [contentSx]),
                ]}
            >
                {children}
            </Box>
        </Paper>
    );
}

export default DashboardSection;

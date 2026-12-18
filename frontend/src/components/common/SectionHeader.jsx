/**
 * AOSMM Section Header
 *
 * Reusable section heading with:
 *
 * - Optional icon
 * - Section title
 * - Optional subtitle
 * - Optional action controls
 *
 * Used throughout the dashboard and other modules.
 */

import {
    Box,
    Stack,
    Typography,
} from "@mui/material";

import { DASHBOARD_CONFIG } from "../../constants/dashboard";

function SectionHeader({
    icon: Icon,
    title,
    subtitle,
    action,
    iconColor = DASHBOARD_CONFIG.gold,
}) {
    return (
        <Stack
            direction="row"
            sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1.5, 
                width: "100%",
                minWidth: 0,
            }}
        >
            {/* Left side: icon and heading */}
            <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: "flex-start", 
                    flex: 1,
                    minWidth: 0,
                }}
            >
                {/* Optional section icon */}
                {Icon && (
                    <Box
                        sx={{
                            color: iconColor,
                            display: "flex",
                            alignItems: "center",
                            flexShrink: 0,
                            pt: 0.25,
                        }}
                    >
                        <Icon
                            size={28}
                            strokeWidth={1.8}
                        />
                    </Box>
                )}

                {/* Section title and subtitle */}
                <Box sx={{ minWidth: 0 }}>

                    {/* Main section heading */}
                    <Typography
                        component="h2"
                        sx={{
                            fontSize: {
                                xs: "1.05rem",
                                lg: "1.2rem",
                            },
                            fontWeight: 700,
                            color: DASHBOARD_CONFIG.textPrimary,
                            lineHeight: 1.3,
                            letterSpacing: "-0.3px",
                        }}
                    >
                        {title}
                    </Typography>

                    {/* Optional section description */}
                    {subtitle && (
                        <Typography
                            sx={{
                                fontSize: "0.8rem",
                                color:
                                    DASHBOARD_CONFIG.textSecondary,
                                mt: 0.25,
                                lineHeight: 1.5,
                            }}
                        >
                            {subtitle}
                        </Typography>
                    )}
                </Box>
            </Stack>

            {/* Right side: optional action controls */}
            {action && (
                <Box
                    sx={{
                        flexShrink: 0,
                        display: "flex",
                        alignItems: "center",
                    }}
                >
                    {action}
                </Box>
            )}
        </Stack>
    );
}

export default SectionHeader;

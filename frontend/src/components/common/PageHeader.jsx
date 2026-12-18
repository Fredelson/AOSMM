/**
 * AOSMM Page Header
 *
 * Reusable page title, subtitle and optional
 * action component for all application modules.
 */

import {
    Box,
    Stack,
    Typography,
} from "@mui/material";

function PageHeader({
    eyebrow,
    title,
    subtitle,
    action,
}) {
    return (
        <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            sx={{ alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between",  width: "100%" }}
        >
            {/* Page title and description */}
            <Box sx={{ minWidth: 0 }}>

                {/* Optional introductory label */}
                {eyebrow && (
                    <Typography
                        sx={{
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            color: "text.secondary",
                            letterSpacing: "0.3px",
                            mb: 0.5,
                        }}
                    >
                        {eyebrow}
                    </Typography>
                )}

                {/* Main page title */}
                <Typography
                    component="h1"
                    sx={{
                        fontSize: {
                            xs: "1.65rem",
                            md: "2rem",
                            xl: "2.25rem",
                        },
                        fontWeight: 700,
                        letterSpacing: "-0.8px",
                        lineHeight: 1.2,
                        color: "#101828",
                    }}
                >
                    {title}
                </Typography>

                {/* Optional page description */}
                {subtitle && (
                    <Typography
                        sx={{
                            color: "text.secondary",
                            fontSize: "0.9rem",
                            mt: 0.5,
                        }}
                    >
                        {subtitle}
                    </Typography>
                )}
            </Box>

            {/* Optional page action */}
            {action && (
                <Box sx={{ flexShrink: 0 }}>
                    {action}
                </Box>
            )}
        </Stack>
    );
}

export default PageHeader;

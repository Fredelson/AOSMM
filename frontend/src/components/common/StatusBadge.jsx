
/**
 * AOSMM Status Badge
 *
 * Displays consistent status labels throughout
 * the application using centralized status colors.
 */

import {
    Box,
    Chip,
} from "@mui/material";

import { STATUS_CONFIG } from "../../constants/dashboard";

function StatusBadge({
    status,
    showDot = false,
    size = "small",
    sx = {},
}) {
    // Normalize the status value
    const normalizedStatus = String(
        status || "draft"
    ).toLowerCase();

    // Retrieve the centralized status configuration
    const config = STATUS_CONFIG[normalizedStatus] || {
        label: status || "Unknown",
        color: "#64748B",
        background: "#F1F5F9",
    };

    return (
        <Chip
            size={size}

            // Optional colored status indicator
            icon={
                showDot ? (
                    <Box
                        component="span"
                        sx={{
                            width: 7,
                            height: 7,
                            borderRadius: "50%",
                            backgroundColor: config.color,
                        }}
                    />
                ) : undefined
            }

            // Display the configured status label
            label={config.label}

            sx={[
                {
                    height: size === "small" ? 25 : 30,
                    borderRadius: "10px",

                    backgroundColor: config.background,
                    color: config.color,

                    fontWeight: 600,
                    fontSize: "0.7rem",

                    // Customize label spacing
                    "& .MuiChip-label": {
                        px: 1.25,
                    },

                    // Customize optional indicator
                    "& .MuiChip-icon": {
                        ml: 1,
                        mr: -0.5,
                    },
                },

                // Allow additional custom styles
                ...(Array.isArray(sx) ? sx : [sx]),
            ]}
        />
    );
}

export default StatusBadge;

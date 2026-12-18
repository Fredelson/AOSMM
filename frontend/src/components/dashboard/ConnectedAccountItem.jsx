/**
 * AOSMM - Connected Account Item
 *
 * Reusable component for displaying an individual
 * social media account.
 *
 * Features:
 * - Social media platform icon
 * - Platform name
 * - Account name
 * - Connection status
 * - Navigation action
 */

import {
    Box,
    Stack,
    Typography,
    Chip,
    ButtonBase,
} from "@mui/material";

// Material UI icons
import ChevronRightIcon from "@mui/icons-material/ChevronRight";

// Existing reusable social media icon component
import SocialPlatformIcon from "../common/SocialPlatformIcon";

// Brand colors
const NAVY = "#102337";

/**
 * Connection status configuration.
 *
 * Defines consistent colors for each
 * possible account connection status.
 */
const connectionStatusStyles = {
    Connected: {
        backgroundColor: "#DCFCE7",
        color: "#15803D",
        dotColor: "#16A34A",
    },

    Pending: {
        backgroundColor: "#FEF3C7",
        color: "#A16207",
        dotColor: "#CA8A04",
    },

    Disconnected: {
        backgroundColor: "#F1F5F9",
        color: "#64748B",
        dotColor: "#94A3B8",
    },

    Error: {
        backgroundColor: "#FEE2E2",
        color: "#B91C1C",
        dotColor: "#DC2626",
    },
};

/**
 * Main reusable account item.
 *
 * @param {Object} account - Social media account
 * @param {Function} onClick - Account click handler
 */
export default function ConnectedAccountItem({
    account,
    onClick,
}) {
    // Retrieve the matching connection status colors
    const statusStyle =
        connectionStatusStyles[account.status] ||
        connectionStatusStyles.Disconnected;

    return (
        <ButtonBase
            onClick={() => onClick?.(account)}
            aria-label={`Manage ${account.name} account`}
            sx={{
                width: "100%",
                display: "flex",
                justifyContent: "flex-start",
                textAlign: "left",
                borderRadius: 2,
                px: 0.5,
                py: 1.5,

                // Subtle hover effect
                transition: "background-color 0.2s ease",

                "&:hover": {
                    backgroundColor: "#F8FAFC",
                },

                "&.Mui-focusVisible": {
                    outline: "2px solid #B58B27",
                    outlineOffset: 2,
                },
            }}
        >
            <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: "center", 
                    width: "100%",
                    minWidth: 0,
                }}
            >
                {/* ==========================
                    SOCIAL MEDIA PLATFORM ICON
                ========================== */}

                <Box
                    sx={{
                        width: 44,
                        height: 44,
                        flexShrink: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: "50%",
                        backgroundColor: account.color,
                        color: "#FFFFFF",

                        // Apply white color to the shared icon
                        "& svg": {
                            fontSize: 27,
                            color: "#FFFFFF !important",
                        },
                    }}
                >
                    <SocialPlatformIcon
                        platform={account.platform}
                    />
                </Box>

                {/* ==========================
                    ACCOUNT INFORMATION
                ========================== */}

                <Box
                    sx={{
                        flex: 1,
                        minWidth: 0,
                    }}
                >
                    {/* Social media platform name */}
                    <Typography
                        sx={{
                            color: NAVY,
                            fontSize: "0.85rem",
                            fontWeight: 700,
                            lineHeight: 1.4,
                        }}
                    >
                        {account.name}
                    </Typography>

                    {/* Account name or username */}
                    <Typography
                        title={account.accountName}
                        sx={{
                            fontSize: "0.75rem",
                            color: "text.secondary",
                            mt: 0.3,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {account.accountName}
                    </Typography>
                </Box>

                {/* ==========================
                    CONNECTION STATUS
                ========================== */}

                <Chip
                    size="small"
                    label={
                        <Stack
                            direction="row"
                            spacing={0.6} sx={{ alignItems: "center" }}> 
                            {/* Connection indicator dot */}
                            <Box
                                sx={{
                                    width: 7,
                                    height: 7,
                                    borderRadius: "50%",
                                    backgroundColor:
                                        statusStyle.dotColor,
                                    flexShrink: 0,
                                }}
                            />

                            {/* Connection status text */}
                            <Box component="span">
                                {account.status}
                            </Box>
                        </Stack>
                    }
                    sx={{
                        height: 24,
                        flexShrink: 0,
                        borderRadius: "8px",
                        fontSize: "0.65rem",
                        fontWeight: 600,
                        backgroundColor:
                            statusStyle.backgroundColor,
                        color: statusStyle.color,

                        "& .MuiChip-label": {
                            px: 1,
                        },
                    }}
                />

                {/* ==========================
                    NAVIGATION ARROW
                ========================== */}

                <ChevronRightIcon
                    sx={{
                        fontSize: 19,
                        color: NAVY,
                        flexShrink: 0,
                    }}
                />
            </Stack>
        </ButtonBase>
    );
}

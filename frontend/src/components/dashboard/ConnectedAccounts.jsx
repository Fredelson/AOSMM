/**
 * AOSMM - Connected Accounts
 *
 * Dashboard component for displaying
 * connected social media accounts.
 *
 * Supported platforms:
 * - Facebook
 * - Instagram
 * - TikTok
 * - WhatsApp Business
 *
 * Frontend only.
 * Actual authentication and connection management
 * will be implemented during backend integration.
 */

import {
    Box,
    Paper,
    Stack,
    Typography,
    Divider,
} from "@mui/material";

// Material UI icons
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import LinkOffIcon from "@mui/icons-material/LinkOff";

// React Router navigation
import { useNavigate } from "react-router-dom";

// Reusable account item component
import ConnectedAccountItem from "./ConnectedAccountItem";

// Temporary frontend sample data


// AOSMM brand colors
const GOLD = "#B58B27";
const NAVY = "#102337";

/**
 * Main Connected Accounts component.
 *
 * The accounts prop allows this component to
 * receive backend API data in the future.
 */
export default function ConnectedAccounts({
    accounts = [],
}) {
    // Initialize React Router navigation
    const navigate = useNavigate();

    /**
     * Navigate to the Settings page when
     * a social media account is selected.
     *
     * The selected account information is passed
     * through React Router navigation state.
     *
     * The Settings module will consume this
     * information in a later development step.
     */
    const handleAccountClick = () => navigate("/settings?tab=social-accounts");

    return (
        <Paper
            elevation={0}
            sx={{
                p: 2.5,
                borderRadius: "16px",
                border: "1px solid #E5E7EB",
                backgroundColor: "#FFFFFF",
                boxShadow:
                    "0 3px 10px rgba(0,0,0,0.04)",
                minWidth: 0,
            }}
        >
            {/* ==============================
                CONNECTED ACCOUNTS HEADER
            ============================== */}

            <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: "flex-start", 
                    mb: 1.5,
                }}
            >
                {/* Gold section icon */}
                <LayersOutlinedIcon
                    sx={{
                        color: GOLD,
                        fontSize: 30,
                        mt: 0.2,
                    }}
                />

                {/* Section title and description */}
                <Box>
                    <Typography
                        sx={{
                            fontSize: "1.05rem",
                            fontWeight: 700,
                            color: NAVY,
                            lineHeight: 1.4,
                        }}
                    >
                        Connected Accounts
                    </Typography>

                    <Typography
                        variant="body2"
                        sx={{
                            color: "text.secondary",
                            mt: 0.3,
                        }}
                    >
                        Manage your social media channels.
                    </Typography>
                </Box>
            </Stack>

            {/* Header separator */}
            <Divider
                sx={{
                    borderColor: "#F1F5F9",
                }}
            />

            {/* ==============================
                EMPTY STATE
            ============================== */}

            {accounts.length === 0 && (
                <Box
                    sx={{
                        py: 5,
                        textAlign: "center",
                    }}
                >
                    {/* Empty account icon */}
                    <LinkOffIcon
                        sx={{
                            fontSize: 40,
                            color: "#94A3B8",
                            mb: 1,
                        }}
                    />

                    <Typography
                        sx={{
                            fontWeight: 600,
                            color: NAVY,
                            mb: 0.5,
                        }}
                    >
                        No connected accounts
                    </Typography>

                    <Typography
                        variant="body2"
                        color="text.secondary"
                    >
                        Connect your social media accounts
                        from Settings.
                    </Typography>
                </Box>
            )}

            {/* ==============================
                SOCIAL MEDIA ACCOUNTS LIST
            ============================== */}

            <Box>
                {accounts.map((account, index) => (
                    <Box key={account.id}>
                        {/* Individual reusable account row */}
                        <ConnectedAccountItem
                            account={account}
                            onClick={handleAccountClick}
                        />

                        {/* Divider between account rows */}
                        {index < accounts.length - 1 && (
                            <Divider
                                sx={{
                                    borderColor: "#F1F5F9",
                                }}
                            />
                        )}
                    </Box>
                ))}
            </Box>

            {/* ==============================
                FRONTEND PREVIEW INDICATOR

                Remove this indicator when actual
                backend connections are implemented.
            ============================== */}

            <Typography
                sx={{
                    mt: 1.5,
                    pt: 1.2,
                    borderTop: "1px solid #F1F5F9",
                    fontSize: "0.65rem",
                    color: "text.secondary",
                    textAlign: "right",
                }}
            >
                Local identifiers only · Not authenticated
            </Typography>
        </Paper>
    );
}

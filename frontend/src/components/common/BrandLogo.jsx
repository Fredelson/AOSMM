/**
 * AOSMM Brand Logo Component
 *
 * Displays the official sidebar branding.
 * Supports expanded and collapsed sidebar modes.
 */

import {
    Box,
    Stack,
    Typography,
} from "@mui/material";

import { branding } from "../../config/branding";
import { colors } from "../../theme/colors";

import useSettingsStore from "../../stores/useSettingsStore";

function BrandLogo({ collapsed = false }) {

    const settings = useSettingsStore(s => s.values);
    // Display compact logo in collapsed mode
    if (collapsed) {
        return (
            <Box
                sx={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    py: 2,
                }}
            >
                <Box
                    component="img"
                    src={settings.logo || branding.logo}
                    alt={settings.companyName}
                    sx={{
                        width: 48,
                        height: 48,
                        objectFit: "contain",
                        backgroundColor: "#FFFFFF",
                        borderRadius: 2,
                        p: 0.5,
                    }}
                />
            </Box>
        );
    }

    // Display full branding in expanded mode
    return (
        <Stack
            spacing={1}
            sx={{ alignItems: "center", 
                pt: 2.5,
                pb: 3.5,
                px: 1,
                textAlign: "center",
            }}
        >
            {/* Company name */}
            <Typography
                sx={{
                    color: "#FFFFFF",
                    fontSize: "1.7rem",
                    fontWeight: 600,
                    letterSpacing: "-1px",
                    whiteSpace: "nowrap",
                }}
            >
                Alpha Omega
            </Typography>

            {/* Gold decorative AOSMM label */}
            <Stack
                direction="row"
                spacing={1.5}
             sx={{ alignItems: "center" }}> 
                {/* Left decorative line */}
                <Box
                    sx={{
                        width: 34,
                        height: "1px",
                        backgroundColor: colors.brand.gold,
                    }}
                />

                <Typography
                    sx={{
                        color: colors.brand.goldLight,
                        fontSize: "0.8rem",
                        fontWeight: 500,
                        letterSpacing: "4px",
                    }}
                >
                    AOSMM
                </Typography>

                {/* Right decorative line */}
                <Box
                    sx={{
                        width: 34,
                        height: "1px",
                        backgroundColor: colors.brand.gold,
                    }}
                />
            </Stack>

            {/* Application description */}
            <Typography
                sx={{
                    color: "#FFFFFF",
                    fontSize: "0.9rem",
                    lineHeight: 1.5,
                    pt: 0.5,
                }}
            >
                Social Media
                <br />
                Marketing Manager
            </Typography>
        </Stack>
    );
}

export default BrandLogo;

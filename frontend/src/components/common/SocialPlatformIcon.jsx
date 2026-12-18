
/**
 * AOSMM Social Platform Icon
 *
 * Reusable social media brand icons.
 *
 * Used throughout the application to maintain
 * consistent platform colors and appearance.
 */

import {
    Box,
    Tooltip,
} from "@mui/material";

import {
    FaFacebook,
    FaInstagram,
    FaTiktok,
    FaWhatsapp,
    FaYoutube,
    FaLinkedin,
} from "react-icons/fa";

import { FaThreads, FaXTwitter } from "react-icons/fa6";
import { Globe } from "lucide-react";

/**
 * Centralized platform configuration.
 */
const PLATFORM_CONFIG = {
    facebook: {
        label: "Facebook",
        icon: FaFacebook,
        color: "#1877F2",
    },

    instagram: {
        label: "Instagram",
        icon: FaInstagram,
        color: "#E1306C",
    },

    tiktok: {
        label: "TikTok",
        icon: FaTiktok,
        color: "#111827",
    },

    threads: {label:"Threads", icon:FaThreads, color:"#151515"},
    x: {label:"X (Twitter)", icon:FaXTwitter, color:"#111827"},
    whatsapp: {
        label: "WhatsApp",
        icon: FaWhatsapp,
        color: "#25D366",
    },

    youtube: {
        label: "YouTube",
        icon: FaYoutube,
        color: "#FF0000",
    },

    linkedin: {
        label: "LinkedIn",
        icon: FaLinkedin,
        color: "#0A66C2",
    },
};

/**
 * Render a social media platform icon.
 */
function SocialPlatformIcon({
    platform,
    size = 20,
    showTooltip = true,
}) {
    // Normalize the platform name
    const raw = String(platform || "").toLowerCase();
    const platformKey = ["x (twitter)","twitter"].includes(raw) ? "x" : raw;

    // Retrieve platform configuration
    const config =
        PLATFORM_CONFIG[platformKey] || {
            label: platform || "Unknown platform",
            icon: Globe,
            color: "#64748B",
        };

    const Icon = config.icon;

    // Render the brand icon
    const iconElement = (
        <Box
            component="span"

            role="img"

            aria-label={config.label}

            sx={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",

                width: size,
                height: size,

                flexShrink: 0,

                color: config.color,

                fontSize: size,
            }}
        >
            <Icon
                size={size}
                aria-hidden="true"
            />
        </Box>
    );

    // Tooltip is optional for compact layouts
    if (!showTooltip) {
        return iconElement;
    }

    return (
        <Tooltip
            title={config.label}
            arrow
        >
            {iconElement}
        </Tooltip>
    );
}

export default SocialPlatformIcon;

/**
 * AOSMM Dashboard Constants
 *
 * Centralized configuration for post statuses,
 * social media platforms and dashboard styling.
 *
 * These constants can be reused across the application.
 */

// Supported post statuses
export const POST_STATUS = {
    DRAFT: "draft",
    PENDING: "pending",
    APPROVED: "approved",
    SCHEDULED: "scheduled",
    PUBLISHING: "publishing",
    PUBLISHED: "published",
    FAILED: "failed",
    REJECTED: "rejected",
    CANCELLED: "cancelled",
};

// Supported social media platforms
export const PLATFORM = {
    FACEBOOK: "facebook",
    INSTAGRAM: "instagram",
    TIKTOK: "tiktok",
    THREADS: "threads",
    X: "x",
    WHATSAPP: "whatsapp",
};

// Supported social media content types
export const CONTENT_TYPE = {
    POST: "post",
    STORY: "story",
    REEL: "reel",
};

// Social media account connection statuses
export const ACCOUNT_STATUS = {
    CONNECTED: "connected",
    DISCONNECTED: "disconnected",
    PENDING: "pending",
    EXPIRED: "expired",
};

// Reusable post status appearance
export const STATUS_CONFIG = {
    draft: {
        label: "Draft",
        color: "#475569",
        background: "#F1F5F9",
    },

    pending: {
        label: "Pending",
        color: "#92400E",
        background: "#FEF3C7",
    },

    approved: {
        label: "Approved",
        color: "#166534",
        background: "#DCFCE7",
    },

    scheduled: {
        label: "Scheduled",
        color: "#1D4ED8",
        background: "#DBEAFE",
    },

    publishing: {
        label: "Publishing",
        color: "#6D28D9",
        background: "#EDE9FE",
    },

    published: {
        label: "Published",
        color: "#166534",
        background: "#DCFCE7",
    },

    failed: {
        label: "Failed",
        color: "#B91C1C",
        background: "#FEE2E2",
    },

    rejected: {
        label: "Rejected",
        color: "#B91C1C",
        background: "#FEE2E2",
    },

    cancelled: {
        label: "Cancelled",
        color: "#64748B",
        background: "#F1F5F9",
    },

    connected: {
        label: "Connected",
        color: "#15803D",
        background: "#DCFCE7",
    },

    disconnected: {
        label: "Disconnected",
        color: "#64748B",
        background: "#F1F5F9",
    },

    expired: {
        label: "Expired",
        color: "#B91C1C",
        background: "#FEE2E2",
    },
};

// Official platform display information
export const PLATFORM_CONFIG = {
    facebook: {
        name: "Facebook",
        color: "#1877F2",
    },

    instagram: {
        name: "Instagram",
        color: "#E4405F",
    },

    tiktok: {
        name: "TikTok",
        color: "#000000",
    },

    threads: {name:"Threads",color:"#151515"},
    x: {name:"X (Twitter)",color:"#111827"},
    whatsapp: {
        name: "WhatsApp Business",
        color: "#25D366",
    },
};

// Dubai business timezone
export const APP_TIMEZONE = "Asia/Dubai";

// Dashboard-specific design configuration
export const DASHBOARD_CONFIG = {
    cardRadius: "14px",
    cardBorder: "#E8E8E8",
    cardShadow: "0 3px 10px rgba(15, 23, 42, 0.05)",

    gold: "#B98A2D",
    goldLight: "#FFF4D9",

    background: "#F7F6F6",
    cardBackground: "#FFFFFF",

    textPrimary: "#101828",
    textSecondary: "#475569",

    sectionGap: 1.75,
};

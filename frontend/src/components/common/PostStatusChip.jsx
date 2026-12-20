
/**
 * AOSMM Post Status Chip
 *
 * Reusable status indicator for posts,
 * scheduling, approvals and publishing.
 */

import { Chip } from "@mui/material";

/**
 * Centralized status appearance.
 */
import { labels } from "../../utils/postWorkflow";
const STATUS_CONFIG = {
    scheduled: {
        label: "Scheduled",
        background: "#DBEAFE",
        color: "#1D4ED8",
    },

    published: {
        label: "Published",
        background: "#DCFCE7",
        color: "#15803D",
    },

    draft: {
        label: "Draft",
        background: "#F1F5F9",
        color: "#475569",
    },

    pendingapproval: {
        label: "Pending approval",
        background: "#FEF3C7",
        color: "#92400E",
    },

    failed: {
        label: "Failed",
        background: "#FEE2E2",
        color: "#B91C1C",
    },

    approved: {
        label: "Approved",
        background: "#D1FAE5",
        color: "#047857",
    },

    rejected: {
        label: "Rejected",
        background: "#FFE4E6",
        color: "#BE123C",
    },
};

/**
 * Render the appropriate status chip.
 */
function PostStatusChip({
    status = "draft",
    compact = false,
}) {
    // Normalize the status
    const statusKey = String(status).toLowerCase();

    // Retrieve the appropriate appearance
    const config =
        STATUS_CONFIG[statusKey] || {
            label: labels[status] || "Unknown",
            background: "#F1F5F9",
            color: "#64748B",
        };

    return (
        <Chip
            label={config.label}

            size="small"

            sx={{
                height: compact ? 23 : 28,

                maxWidth: "100%",

                borderRadius: "20px",

                backgroundColor:
                    config.background,

                color: config.color,

                fontSize: compact
                    ? "0.65rem"
                    : "0.75rem",

                fontWeight: 600,

                "& .MuiChip-label": {
                    px: compact ? 0.75 : 1.25,
                },
            }}
        />
    );
}

export default PostStatusChip;

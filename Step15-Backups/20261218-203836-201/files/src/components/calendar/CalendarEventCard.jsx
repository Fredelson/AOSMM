/** Step 8.13: responsive Calendar refinements; existing data workflow retained. */
/** Step 8.6: visual calendar event using the original saved media. */
import { useEffect, useState } from "react";
import { Box, Typography } from "@mui/material";
import { Image, Video, FileText } from "lucide-react";
import SocialPlatformIcon from "../common/SocialPlatformIcon";

// A single-platform tint; neutral gold for multi-platform posts.
const tints = { facebook: "#EAF3FF", instagram: "#FCEAF1", tiktok: "#F1F5F9" };

// Each mounted preview owns its URL and releases it when replaced or removed.
function MediaPreview({ file, count }) {
    const [preview, setPreview] = useState(null);
    const [failedUrl, setFailedUrl] = useState(null);
    const isImage = file instanceof Blob && file.type.startsWith("image/");
    useEffect(() => {
        if (!isImage) return;
        const url = URL.createObjectURL(file);
        let active = true;
        queueMicrotask(() => { if (active) setPreview({ file, url }); });
        return () => { active = false; URL.revokeObjectURL(url); };
    }, [file, isImage]);
    const url = preview?.file === file ? preview.url : null;
    const Icon = file?.type?.startsWith("video/") ? Video : file ? Image : FileText;
    return <Box sx={{ position: "relative", height: { xs: 48, sm: 64, xl: 80 }, borderRadius: "4px", overflow: "hidden", bgcolor: "#FFFFFF", display: "grid", placeItems: "center" }}>
        {isImage && url && failedUrl !== url ? <Box component="img" src={url} alt="Saved flyer" onError={() => setFailedUrl(url)} sx={{ width: "100%", height: "100%", objectFit: "contain", opacity: 1, filter: "none", display: "block" }}/>
            : <Icon size={20} aria-label={file ? "Media preview" : "Text-only post"}/>}
        {count > 1 && <Box sx={{ position: "absolute", right: 3, bottom: 3, bgcolor: "#0B1D36", color: "white", px: 0.5, borderRadius: "3px", fontSize: 10 }}>+{count - 1}</Box>}
    </Box>;
}

export default function CalendarEventCard({ info, compact }) {
    const { contentTitle, status, media = [], platforms = [] } = info.event.extendedProps;
    const uniquePlatforms = [...new Set(platforms)];
    // Prefer a real image; video-only records use an indicator, not a fake flyer.
    const file = media.find(item => item?.type?.startsWith("image/")) || media[0];
    const statusLabel = status === "pendingApproval" ? "Pending approval" : status ? status[0].toUpperCase() + status.slice(1) : "Unknown";
    const background = status === "draft" ? "#F1F5F9" : uniquePlatforms.length === 1 ? tints[uniquePlatforms[0]] || "#FFF6DC" : "#FFF6DC";
    return <Box title={`${contentTitle} · ${info.timeText} · ${statusLabel}`} sx={{ bgcolor: background, color: "#172B4D", borderRadius: "5px", p: 0.5, minWidth: 0, overflow: "hidden", borderLeft: "2px solid", borderColor: status === "draft" ? "#94A3B8" : "#D4AF37", height: compact ? "100%" : "auto" }}>
        {/* Month cards show the flyer; short time-grid events prioritize text. */}
        {!compact && <MediaPreview file={file} count={media.length}/>}
        <Typography component="div" noWrap sx={{ fontSize: 11, fontWeight: 600, lineHeight: 1.3, mt: compact ? 0 : 0.4 }}>{contentTitle}</Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.4, minWidth: 0 }}>
            {uniquePlatforms.map(platform => <SocialPlatformIcon key={platform} platform={platform} size={12} showTooltip={false}/>)}
            <Typography component="span" sx={{ fontSize: 10, lineHeight: 1.3 }}>{info.timeText}</Typography>
        </Box>
        {!compact && <Typography component="div" noWrap sx={{ fontSize: 10, lineHeight: 1.3, color: "#475569" }}>{statusLabel}</Typography>}
    </Box>;
}

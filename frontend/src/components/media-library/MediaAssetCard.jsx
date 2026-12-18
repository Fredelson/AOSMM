/** Standalone read-only asset card. Existing selection cards remain unchanged. */
import { useState } from "react";
import { Box, Paper, Typography, Chip } from "@mui/material";
import { Image, Video } from "lucide-react";
import useMediaObjectUrl from "../../hooks/useMediaObjectUrl";
import { formatFileSize, getMediaType } from "../../utils/mediaUtils";

// Isolate preview state by URL so replacement files reset loading and errors.
function Preview({ url, video, name }) {
    const [state, setState] = useState("loading");
    return <>
        {state !== "error" && (video ? <Box component="video" src={url} muted playsInline preload="metadata"
            aria-label={name} onLoadedData={() => setState("ready")} onError={() => setState("error")}
            sx={{ width: "100%", height: "100%", objectFit: "contain" }} /> :
            <Box component="img" src={url} alt={name} loading="lazy" decoding="async" onLoad={() => setState("ready")} onError={() => setState("error")}
            sx={{ width: "100%", height: "100%", objectFit: "contain" }} />)}
        {state !== "ready" && <Typography variant="caption" sx={{ position: "absolute", bottom: 8, bgcolor: "background.paper", px: 1, borderRadius: 1 }}>{state === "error" ? "Preview unavailable" : "Loading preview…"}</Typography>}
    </>;
}
export default function MediaAssetCard({ record }) {
    const { url, failed } = useMediaObjectUrl(record.file);
    const type = getMediaType(record.file instanceof File ? record.file : { });
    // MIME and extension fallback for structured-cloned Blob records.
    const video = type === "video" || String(record.type || "").startsWith("video/") || /\.(mp4|mov|webm)$/i.test(record.name || "");
    const Icon = video ? Video : Image;
    const date = new Date(record.uploadedAt || "");
    const dateLabel = Number.isNaN(date.getTime()) ? "Upload date unavailable" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    return <Paper component="article" variant="outlined" sx={{ minWidth: 0, overflow: "hidden", borderRadius: 2 }}>
        {/* Contain rather than crop promotional artwork. No autoplay. */}
        <Box sx={{ position: "relative", aspectRatio: "4 / 3", bgcolor: "#F5F7FA", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {url && !failed ? <Preview key={url} url={url} video={video} name={record.name} /> : <Typography variant="caption">{failed ? "Preview unavailable" : "Loading preview…"}</Typography>}
            <Chip size="small" icon={<Icon size={15}/>} label={video ? "Video" : "Image"} sx={{ position: "absolute", top: 8, left: 8, bgcolor: "background.paper", color: "#0B1D36" }} />
        </Box>
        <Box sx={{ p: 1.5 }}>
            <Typography variant="body2" fontWeight={600} noWrap title={record.displayName || record.name}>{record.displayName || record.name}</Typography>
            <Typography variant="caption" color="text.secondary" display="block">{formatFileSize(record.size)}</Typography>
            <Typography variant="caption" color="text.secondary" display="block">{dateLabel}</Typography>
        </Box>
    </Paper>;
}

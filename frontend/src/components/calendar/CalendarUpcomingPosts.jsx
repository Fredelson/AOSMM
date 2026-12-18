/** Step 8.10: read-only selected-day list, derived from the same filtered events as the grid. */
import { useEffect, useState } from "react";
import { Box, Paper, Typography, ButtonBase, Chip } from "@mui/material";
import { CalendarDays, Image, Video, FileText, ChevronRight, Clock } from "lucide-react";
import dayjs from "dayjs";
import SectionHeader from "../common/SectionHeader";
import SocialPlatformIcon from "../common/SocialPlatformIcon";
import { getContentTypeLabel } from "../../constants/contentTypes";

const statuses = { draft: "Draft", pendingApproval: "Pending approval", approved: "Approved", rejected: "Rejected", scheduled: "Scheduled", published: "Published", failed: "Failed" };
// Each image owns a temporary URL; video-only posts use a clear video indicator.
function Thumbnail({ media }) {
    const file = media.find(item => item instanceof Blob && item.type.startsWith("image/")) || media[0];
    const isImage = file instanceof Blob && file.type.startsWith("image/");
    const [preview, setPreview] = useState(null);
    const [failed, setFailed] = useState(null);
    useEffect(() => {
        if (!isImage) return;
        const url = URL.createObjectURL(file);
        let active = true;
        queueMicrotask(() => { if (active) setPreview({ file, url }); });
        return () => { active = false; URL.revokeObjectURL(url); };
    }, [file, isImage]);
    const url = preview?.file === file ? preview.url : null;
    const Icon = file?.type?.startsWith("video/") ? Video : file ? Image : FileText;
    return <Box sx={{ width: 64, height: 78, flexShrink: 0, position: "relative", bgcolor: "#F1F5F9", borderRadius: 1, overflow: "hidden", display: "grid", placeItems: "center", color: "#64748B" }}>
        {isImage && url && failed !== url ? <Box component="img" src={url} alt={file.name || "Saved flyer"} onError={() => setFailed(url)} sx={{ width: "100%", height: "100%", objectFit: "contain" }}/> : <Icon size={24} aria-label={file?.type?.startsWith("video/") ? "Video attachment" : file ? "Media attachment" : "Text-only post"}/>}
        {media.length > 1 && <Box sx={{ position: "absolute", bottom: 2, right: 2, bgcolor: "#0B1D36", color: "white", px: 0.5, borderRadius: 0.5, fontSize: 10 }}>+{media.length - 1}</Box>}
    </Box>;
}

// Event start is already shifted to Dubai wall-clock coordinates; format in UTC to avoid shifting twice.
const timeFormat = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit", hour12: true });
function PostRow({ event, onPostClick }) {
    const { postId, contentTitle, status, contentType, media = [], platforms = [] } = event.extendedProps;
    const time = timeFormat.format(new Date(event.start));
    return <ButtonBase onClick={() => onPostClick(postId)} aria-label={`View ${contentTitle}, ${time}, ${statuses[status] || "Unknown status"}`} sx={{ width: "100%", textAlign: "left", justifyContent: "flex-start", alignItems: "center", gap: 1, p: 1, border: "1px solid", borderColor: "divider", borderRadius: 2, "&:hover": { bgcolor: "#FFFBEB", borderColor: "#D4AF37" }, "&.Mui-focusVisible": { outline: "2px solid #D4AF37", outlineOffset: -2 } }}>
        <Thumbnail media={media}/>
        <Box sx={{ flex: 1, minWidth: 0, display: "grid", gap: 0.5 }}>
            <Typography variant="body2" fontWeight={700} sx={{ overflowWrap: "anywhere" }}>{contentTitle}</Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.5 }}>{[...new Set(platforms)].map(platform => <SocialPlatformIcon key={platform} platform={platform} size={14} showTooltip={false}/>)}<Typography variant="caption" color="text.secondary">{getContentTypeLabel(contentType)}</Typography></Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color: "text.secondary" }}><Clock size={13}/><Typography variant="caption">{time}</Typography></Box>
            <Typography variant="caption" sx={{ color: status === "pendingApproval" ? "#92400E" : "#475569", fontWeight: 600 }}>{statuses[status] || "Unknown status"}</Typography>
        </Box>
        <ChevronRight size={15} color="#64748B" style={{ flexShrink: 0 }}/>
    </ButtonBase>;
}

export default function CalendarUpcomingPosts({ selected, loading, error, events, filtered, onPostClick }) {
    // Filter and sort a new array; never mutate the shared Calendar event list.
    const rows = events.filter(event => event.start.slice(0, 10) === selected).sort((a, b) => a.start.localeCompare(b.start) || String(a.id).localeCompare(String(b.id)));
    return <Paper variant="outlined" sx={{ p: 2, borderRadius: "14px", minWidth: 0 }}>
        <SectionHeader icon={CalendarDays} title="Upcoming Posts" subtitle={dayjs(selected).format("ddd, MMM D, YYYY")} action={!loading && !error && <Chip size="small" label={rows.length} aria-label={`${rows.length} posts`} sx={{ bgcolor: "#FFF5D6", color: "#92400E", fontWeight: 700 }}/>}/>
        {loading || error || !rows.length ? <Typography role="status" color="text.secondary" variant="body2" sx={{ py: 4, textAlign: "center" }}>{loading ? "Loading saved posts…" : error ? "Unable to load posts." : filtered ? "No matching posts on this date." : "No saved posts on this date."}</Typography> : <>
            <Box aria-label="Posts on selected date" sx={{ display: "grid", gap: 1, mt: 2, maxHeight: 420, overflowY: "auto", p: 0.25 }}>{rows.map(event => <PostRow key={event.id} event={event} onPostClick={onPostClick}/>)}</Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>All publishing times are in Asia/Dubai.</Typography>
        </>}
    </Paper>;
}

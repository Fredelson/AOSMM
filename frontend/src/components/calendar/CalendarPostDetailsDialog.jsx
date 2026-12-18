/** Step 8.8: read-only details for an original saved calendar post. */
import { useEffect, useState } from "react";
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, Typography, useMediaQuery, useTheme } from "@mui/material";
import { X } from "lucide-react";
import SocialPlatformIcon from "../common/SocialPlatformIcon";
import { getContentTypeLabel } from "../../constants/contentTypes";

// Each attachment owns its object URL; closing the dialog releases it.
function Attachment({ file, index }) {
    const [preview, setPreview] = useState(null);
    const [failed, setFailed] = useState(null);
    const supported = file instanceof Blob && /^(image|video)\//.test(file.type);
    useEffect(() => {
        if (!supported) return;
        const url = URL.createObjectURL(file);
        let active = true;
        queueMicrotask(() => { if (active) setPreview({ file, url }); });
        return () => { active = false; URL.revokeObjectURL(url); };
    }, [file, supported]);
    const url = preview?.file === file ? preview.url : null;
    const name = file?.name || `Attachment ${index + 1}`;
    const style = { width: "100%", maxHeight: 420, objectFit: "contain", display: "block", bgcolor: "#F5F7FA" };
    return <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, overflow: "hidden" }}>
        {supported && url && failed !== url ? (file.type.startsWith("image/")
            ? <Box component="img" src={url} alt={name} sx={style} onError={() => setFailed(url)}/>
            : <Box component="video" src={url} controls preload="metadata" aria-label={name} sx={style} onError={() => setFailed(url)}/>)
            : <Typography sx={{ p: 2 }} color="text.secondary">{supported && failed !== url ? "Loading preview…" : "Preview unavailable"}</Typography>}
        <Typography variant="caption" sx={{ display: "block", p: 1, overflowWrap: "anywhere" }}>{name}</Typography>
    </Box>;
}

const statuses = { pendingApproval: "Pending approval", draft: "Draft", approved: "Approved", rejected: "Rejected", scheduled: "Scheduled", published: "Published", failed: "Failed" };
import { PLATFORM_LABELS as platformNames } from "../../constants/platforms";
import { platformCaption } from "../../utils/platformUtils";
// Format the real UTC instant, not FullCalendar's shifted display coordinate.
function scheduleLabel(post) {
    const instant = Date.parse(post.scheduledAt);
    if (Number.isFinite(instant)) return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", dateStyle: "full", timeStyle: "short", hour12: true }).format(instant) + " (Dubai, UTC+04:00)";
    return post.values?.scheduleMode === "afterApproval" ? "After approval — no fixed time" : "Not scheduled";
}

export default function CalendarPostDetailsDialog({ post, open, onClose, extraAction }) {
    const theme = useTheme();
    const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
    const values = post?.values || {};
    const media = Array.isArray(values.media) ? values.media : [];
    const platforms = Array.isArray(values.platforms) ? [...new Set(values.platforms)] : [];
    const caption = typeof values.caption === "string" ? values.caption : "";
    // Hashtags are derived for display only; the saved caption remains unchanged.
    const hashtags = [...new Set(caption.match(/#[\p{L}\p{N}_]+/gu) || [])];
    return <Dialog open={open} onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="md" aria-labelledby="calendar-post-details-title" slotProps={{ paper: { sx: { borderRadius: fullScreen ? 0 : 3 } } }}>
        <DialogTitle id="calendar-post-details-title" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, color: "#0B1D36" }}>
            Post Details <IconButton aria-label="Close post details" onClick={onClose}><X size={22}/></IconButton>
        </DialogTitle>
        <DialogContent dividers>
            {open && post && <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,1fr) minmax(0,1fr)" }, gap: 3 }}>
                <Box sx={{ display: "grid", gap: 1.5, alignContent: "start" }}>
                    <Typography variant="subtitle1" fontWeight={700}>Media ({media.length})</Typography>
                    {media.length ? media.map((file, index) => <Attachment key={`${post.id}-${index}`} file={file} index={index}/>) : <Typography color="text.secondary">No media attached.</Typography>}
                </Box>
                <Box sx={{ display: "grid", gap: 1.5, alignContent: "start", minWidth: 0 }}>
                    <Typography variant="h5" sx={{ overflowWrap: "anywhere" }}>{values.title || "Untitled draft"}</Typography>
                    <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}><Chip label={getContentTypeLabel(values.contentType)}/><Chip label={statuses[post.status] || "Unknown status"} sx={{ bgcolor: post.status === "pendingApproval" ? "#FEF3C7" : "#F1F5F9", color: "#172B4D" }}/></Box>
                    <Typography variant="subtitle2">Publishing schedule</Typography>
                    <Typography variant="body2">{scheduleLabel(post)}</Typography>
                    <Typography variant="subtitle2">Platforms</Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>{platforms.length ? platforms.map(platform => <Box key={platform} sx={{ display: "flex", alignItems: "center", gap: 0.75 }}><SocialPlatformIcon platform={platform} showTooltip={false}/><Typography variant="body2">{platformNames[platform] || platform}</Typography></Box>) : <Typography color="text.secondary">No platforms selected.</Typography>}</Box>
                    <Divider/>
                    <Typography variant="subtitle2">Caption</Typography>
                    <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{caption || "No caption saved."}</Typography>
                    {values.campaign && <Typography variant="body2">Campaign: {values.campaign}</Typography>}
                    {values.expiresOn && <Typography variant="body2">Promotion expiry: {values.expiresOn} (Dubai)</Typography>}
                    {platforms.filter(id=>values.platformCaptions?.[id]?.trim()).map(id=><Box key={id}><Typography variant="subtitle2">{platformNames[id]} caption</Typography><Typography variant="body2" sx={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{platformCaption(values,id)}</Typography></Box>)}
                    {hashtags.length > 0 && <><Typography variant="subtitle2">Hashtags</Typography><Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>{hashtags.map(tag => <Chip key={tag} size="small" label={tag} sx={{ maxWidth: "100%" }}/>)}</Box></>}
                    <Typography variant="caption" color="text.secondary">Read-only preview. Manual approval is required before publishing.</Typography>
                </Box>
            </Box>}
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>{extraAction}<Button variant="contained" onClick={onClose}>Close</Button></DialogActions>
    </Dialog>;
}


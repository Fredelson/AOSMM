/** Step 7.10: Local, reactive social media preview. No publishing. */
import { useState } from "react";
import useMediaObjectUrl from "../../hooks/useMediaObjectUrl";
import { useWatch } from "react-hook-form";
import { Avatar, Box, Paper, Typography, Tabs, Tab, Divider, IconButton } from "@mui/material";
import FacebookIcon from "@mui/icons-material/Facebook";
import InstagramIcon from "@mui/icons-material/Instagram";
import MusicNoteIcon from "@mui/icons-material/MusicNote";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import PublicOutlinedIcon from "@mui/icons-material/PublicOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import ThumbUpOutlinedIcon from "@mui/icons-material/ThumbUpOutlined";
import ChatBubbleOutlineIcon from "@mui/icons-material/ModeCommentOutlined";
import ShareOutlinedIcon from "@mui/icons-material/ShareOutlined";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import BookmarkBorderIcon from "@mui/icons-material/BookmarkBorder";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { colors } from "../../theme/colors";
import { getMediaType, getFileKey, isBrowserFile } from "../../utils/mediaUtils";

// Each mounted media element owns one object URL and releases it on cleanup.
function LocalMedia({ file, vertical }) {
    const { url, failed: resourceFailed } = useMediaObjectUrl(file);
    const [failedUrl, setFailedUrl] = useState(null);
    const failed = resourceFailed || (Boolean(url) && failedUrl === url);
    const type = getMediaType(file);
    const style = { width: "100%", height: "100%", objectFit: "contain", display: "block" };
    return (
        <Box sx={{ width: "100%", aspectRatio: vertical ? "9 / 16" : "1 / 1", bgcolor: vertical ? colors.brand.navyDark : colors.background.default, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {!file || failed || type === "unknown" ? (
                <Box sx={{ textAlign: "center", p: 2, color: vertical ? colors.text.white : colors.text.secondary }}>
                    <ImageOutlinedIcon sx={{ fontSize: 52, color: colors.text.disabled }} />
                    <Typography variant="body2">Media preview</Typography>
                    <Typography variant="caption">{file ? "This media cannot be previewed in your browser." : "No media selected"}</Typography>
                </Box>
            ) : !url ? <Typography variant="caption">Loading media…</Typography> : type === "video" ? (
                <video src={url} controls playsInline preload="metadata" style={style} onError={() => setFailedUrl(url)} aria-label={file.name} />
            ) : <img src={url} alt={file.name} style={style} onError={() => setFailedUrl(url)} />}
        </Box>
    );
}

// Decorative engagement actions do not interact with social networks.
function PreviewAction({ icon: Icon, label }) {
    return <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 0.5, minWidth: 0, color: "text.secondary" }}>
        <Icon sx={{ fontSize: 16, flexShrink: 0 }} />
        <Typography variant="caption" sx={{ fontSize: "0.7rem" }}>{label}</Typography>
    </Box>;
}

import useSettingsStore from "../../stores/useSettingsStore";

export default function ContentPreview({ control }) {
    const settings = useSettingsStore(s => s.values);
    // Subscribe directly to the existing wizard form, including AI edits.
    const caption = useWatch({ control, name: "caption" }) ?? "";
    const media = useWatch({ control, name: "media" });
    const contentType = useWatch({ control, name: "contentType" }) ?? "post";
    const files = Array.isArray(media) ? media.filter(isBrowserFile) : [];
    const [platform, setPlatform] = useState(0);
    const [selectedKey, setSelectedKey] = useState(null);
    // Derive a safe selection after removal or clearing without mutating form state.
    const index = Math.max(0, files.findIndex(file => getFileKey(file) === selectedKey));
    const file = files[index];
    const vertical = platform === 2 || contentType !== "post";
    const platformColor = [colors.social.facebook, colors.social.instagram, colors.social.tiktok][platform];
    const move = delta => setSelectedKey(getFileKey(files[(index + delta + files.length) % files.length]));
    const captionView = <Typography variant="body2" sx={{ px: 1.75, py: 1.25, fontSize: "0.8rem", whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: caption ? colors.text.primary : colors.text.secondary }}>{caption || "Your caption will appear here."}</Typography>;
    return (
        <Paper variant="outlined" sx={{ borderRadius: "12px", borderColor: colors.border.light, bgcolor: colors.background.paper, overflow: "hidden", minWidth: 0 }}>
            <Box sx={{ p: 2.5 }}>
                <Typography variant="h6" sx={{ fontWeight: 700, color: colors.brand.navy }}>Live Preview</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>See how your content will appear on social media.</Typography>
            </Box>
            <Divider />
            <Box sx={{ p: { xs: 2, sm: 2.5 } }}>
                {/* Platform tabs are preview controls, not publishing selections. */}
                <Tabs value={platform} onChange={(_, value) => setPlatform(value)} variant="fullWidth" aria-label="Social media preview platforms" sx={{ mb: 2.5, "& .MuiTabs-indicator": { bgcolor: colors.brand.gold }, "& .MuiTab-root": { minWidth: 0, px: 0.5, fontSize: "0.75rem", textTransform: "none" }, "& .Mui-selected": { color: `${platformColor} !important` } }}>
                    <Tab icon={<FacebookIcon fontSize="small" />} label="Facebook" />
                    <Tab icon={<InstagramIcon fontSize="small" />} label="Instagram" />
                    <Tab icon={<MusicNoteIcon fontSize="small" />} label="TikTok" />
                </Tabs>
                <Paper variant="outlined" sx={{ borderRadius: "10px", borderColor: colors.border.light, overflow: "hidden" }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, p: 1.75 }}>
                        <Avatar src={settings.logo || undefined} alt={settings.companyName} sx={{ width: 40, height: 40, bgcolor: colors.brand.navy, color: colors.brand.gold, fontSize: 14, fontWeight: 700 }}>AO</Avatar>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.8rem", overflowWrap: "anywhere" }}>{settings[["facebook","instagram","tiktok"][platform]] || settings.companyName}</Typography>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}><Typography variant="caption" color="text.secondary">{contentType === "post" ? "Just now" : contentType === "reel" ? "Reel preview" : "Story preview"}</Typography>{platform === 0 && <PublicOutlinedIcon sx={{ fontSize: 12, color: colors.text.secondary }} />}</Box>
                        </Box>
                        <MoreHorizIcon color="action" />
                    </Box>
                    {platform === 0 && captionView}
                    {/* Remount when the file changes to reset playback and error state. */}
                    <LocalMedia key={file ? getFileKey(file) : "empty"} file={file} vertical={vertical} />
                    {files.length > 1 && <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 1 }}>
                        <IconButton aria-label="Previous media" onClick={() => move(-1)}><ChevronLeftIcon /></IconButton>
                        <Typography variant="caption" color="text.secondary">{index + 1} / {files.length}</Typography>
                        <IconButton aria-label="Next media" onClick={() => move(1)}><ChevronRightIcon /></IconButton>
                    </Box>}
                    <Divider />
                    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 0.5, py: 1.5, px: 0.5 }}>
                        <PreviewAction icon={platform === 0 ? ThumbUpOutlinedIcon : FavoriteBorderIcon} label="Like" />
                        <PreviewAction icon={ChatBubbleOutlineIcon} label="Comment" />
                        <PreviewAction icon={platform === 1 ? BookmarkBorderIcon : ShareOutlinedIcon} label={platform === 1 ? "Save" : "Share"} />
                    </Box>
                    {platform !== 0 && captionView}
                </Paper>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", mt: 2, lineHeight: 1.6 }}>This is a visual preview, not a published post. Actual platform layouts may differ.</Typography>
            </Box>
        </Paper>
    );
}

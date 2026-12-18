/** Accessible selectable thumbnail with object URL cleanup. */
import { useState } from "react";
import useMediaObjectUrl from "../../hooks/useMediaObjectUrl";
import { Box, ButtonBase, Typography, Chip } from "@mui/material";
import { colors } from "../../theme/colors";
import { getMediaType, formatFileSize } from "../../utils/mediaUtils";

export default function MediaLibraryCard({ file, displayName, selected, disabledReason, onSelect }) {
    // Shared hook manages preview resources; errors belong to a specific URL.
    const { url, failed: resourceFailed } = useMediaObjectUrl(file);
    const [failedUrl, setFailedUrl] = useState(null);
    const failed = resourceFailed || (Boolean(url) && failedUrl === url);
    const type = getMediaType(file);
    return (
        <ButtonBase component="button" type="button" disabled={Boolean(disabledReason)}
            aria-pressed={selected} aria-label={`${file.name}${disabledReason ? `: ${disabledReason}` : ""}`}
            onClick={onSelect} sx={{ display: "block", textAlign: "left", minWidth: 0,
                border: "2px solid", borderColor: selected ? colors.brand.gold : colors.border.light,
                borderRadius: "10px", overflow: "hidden", bgcolor: colors.background.paper,
                "&.Mui-focusVisible": { outline: `2px solid ${colors.brand.navy}` } }}>
            <Box sx={{ position: "relative", aspectRatio: "4 / 3", bgcolor: colors.background.hover,
                display: "flex", alignItems: "center", justifyContent: "center" }}>
                {url && !failed ? (
                    <Box component={type === "video" ? "video" : "img"} src={url}
                        {...(type === "video" ? { muted: true, playsInline: true, preload: "metadata" } : { alt: file.name })}
                        onError={() => setFailedUrl(url)} sx={{ width: "100%", height: "100%", objectFit: "contain" }} />
                ) : <Typography variant="caption">{failed ? "Preview unavailable" : "Loading preview…"}</Typography>}
                <Chip size="small" label={type === "video" ? "Video" : "Image"} sx={{ position: "absolute", top: 8, left: 8 }} />
                <Box sx={{ position: "absolute", top: 8, right: 8, bgcolor: selected ? colors.brand.gold : colors.background.paper,
                    color: colors.brand.navy, borderRadius: "50%", width: 24, height: 24, textAlign: "center" }}>
                    {selected ? "✓" : "○"}
                </Box>
            </Box>
            <Box sx={{ p: 1.25 }}>
                <Typography variant="body2" fontWeight={600} noWrap title={file.name}>{displayName || file.name}</Typography>
                <Typography variant="caption" color="text.secondary">{formatFileSize(file.size)}</Typography>
                {disabledReason && <Typography display="block" variant="caption" color="text.secondary">{disabledReason}</Typography>}
            </Box>
        </ButtonBase>
    );
}

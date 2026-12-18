/**
 * AOSMM Media File Card
 *
 * Development Step 7.5.
 *
 * Displays selected local media files.
 *
 * Features:
 * - Image thumbnails.
 * - Video previews.
 * - File name and size.
 * - Individual file removal.
 * - Preview error handling.
 * - Browser object URL cleanup.
 */

import { useState } from "react";
import useMediaObjectUrl from "../../hooks/useMediaObjectUrl";

import {
    Box,
    Typography,
    IconButton,
    Chip,
    SvgIcon,
    Tooltip,
} from "@mui/material";

import { colors } from "../../theme/colors";

import {
    getMediaType,
    formatFileSize,
} from "../../utils/mediaUtils";

/**
 * Local remove icon.
 *
 * Use SvgIcon to avoid unresolved imports
 * from the installed MUI icons package.
 */
function RemoveIcon(props) {
    return (
        <SvgIcon {...props}>
            <path d="M18.3 5.71 12 12l6.3 6.29-1.41 1.42L10.59 13.41 4.29 19.71 2.88 18.29 9.17 12 2.88 5.71 4.29 4.29l6.3 6.3 6.3-6.3z" />
        </SvgIcon>
    );
}

/**
 * Fallback media preview icon.
 */
function MediaIcon(props) {
    return (
        <SvgIcon {...props}>
            <path d="M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 2v14h16V5H4z" />
            <path d="m5 17 4-5 3 3 3-4 4 6z" />
        </SvgIcon>
    );
}

/**
 * Individual media file card.
 *
 * Props:
 * file     - Browser File object.
 * onRemove - Callback for removing this file.
 */
export default function MediaFileCard({
    file,
    onRemove,
}) {

    /* ==========================================
       SECTION 1: PREVIEW STATE
       ========================================== */

    // Shared hook owns the URL and releases it when the file changes.
    const { url: previewUrl, failed: resourceFailed } = useMediaObjectUrl(file);
    const [failedUrl, setFailedUrl] = useState(null);
    const previewError = resourceFailed || (Boolean(previewUrl) && failedUrl === previewUrl);
    const mediaType = getMediaType(file);

    /* ==========================================
       SECTION 3: MEDIA CARD LAYOUT
       ========================================== */

    return (
        <Box
            sx={{
                minWidth: 0,
                border: "1px solid",
                borderColor: colors.border.light,
                borderRadius: "10px",
                bgcolor: colors.background.paper,
                overflow: "hidden",
            }}
        >

            {/* Media thumbnail container */}
            <Box
                sx={{
                    position: "relative",
                    aspectRatio: "4 / 3",
                    bgcolor: colors.background.hover,
                    overflow: "hidden",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                }}
            >

                {/* Image thumbnail */}
                {previewUrl &&
                    !previewError &&
                    mediaType === "image" && (

                    <Box
                        component="img"
                        src={previewUrl}
                        alt={file.name}
                        onError={() =>
                            setFailedUrl(previewUrl)
                        }
                        sx={{
                            width: "100%",
                            height: "100%",
                            objectFit: "contain",
                            display: "block",
                        }}
                    />
                )}

                {/* Video preview */}
                {previewUrl &&
                    !previewError &&
                    mediaType === "video" && (

                    <Box
                        component="video"
                        src={previewUrl}
                        controls
                        muted
                        playsInline
                        preload="metadata"
                        onError={() =>
                            setFailedUrl(previewUrl)
                        }
                        sx={{
                            width: "100%",
                            height: "100%",
                            objectFit: "contain",
                            bgcolor: "#000000",
                        }}
                    />
                )}

                {/* Fallback for unavailable previews */}
                {(!previewUrl || previewError) && (
                    <Box
                        sx={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 0.5,
                            p: 1,
                        }}
                    >
                        <MediaIcon
                            sx={{
                                fontSize: 36,
                                color: colors.brand.goldDark,
                            }}
                        />

                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ textAlign: "center" }}
                        >
                            {previewError
                                ? "Preview unavailable"
                                : "Loading preview..."}
                        </Typography>
                    </Box>
                )}

                {/* Media type indicator */}
                <Chip
                    label={
                        mediaType === "video"
                            ? "Video"
                            : "Image"
                    }
                    size="small"
                    sx={{
                        position: "absolute",
                        top: 8,
                        left: 8,
                        height: 22,
                        bgcolor: "rgba(11, 29, 54, 0.85)",
                        color: "#FFFFFF",
                        fontSize: "0.65rem",
                    }}
                />

                {/* Remove selected media */}
                <Tooltip title="Remove file">
                    <IconButton
                        type="button"
                        size="small"
                        aria-label={`Remove ${file.name}`}
                        onClick={onRemove}
                        sx={{
                            position: "absolute",
                            top: 6,
                            right: 6,
                            zIndex: 1,
                            bgcolor: "#FFFFFF",
                            color: colors.status.error,
                            boxShadow:
                                "0 1px 4px rgba(0,0,0,0.15)",

                            "&:hover": {
                                bgcolor: "#FEE2E2",
                            },
                        }}
                    >
                        <RemoveIcon
                            sx={{ fontSize: 16 }}
                        />
                    </IconButton>
                </Tooltip>

            </Box>

            {/* File information */}
            <Box sx={{ p: 1.25 }}>

                {/* File name */}
                <Tooltip title={file.name}>
                    <Typography
                        variant="body2"
                        noWrap
                        sx={{
                            fontWeight: 600,
                            color: colors.text.primary,
                        }}
                    >
                        {file.name}
                    </Typography>
                </Tooltip>

                {/* File size */}
                <Typography
                    variant="caption"
                    sx={{
                        display: "block",
                        color: colors.text.secondary,
                        mt: 0.25,
                    }}
                >
                    {formatFileSize(file.size)}
                </Typography>

                {/* Local selection status */}
                <Typography
                    variant="caption"
                    sx={{
                        display: "block",
                        color: previewError
                            ? colors.status.warning
                            : colors.status.success,
                        fontWeight: 500,
                        mt: 0.75,
                    }}
                >
                    {previewError
                        ? "Selected — no preview"
                        : "Selected locally"}
                </Typography>

            </Box>

        </Box>
    );
}

/**
 * AOSMM Planner Post Card
 *
 * Displays a scheduled promotional post.
 *
 * Supports:
 * - Flyer thumbnails
 * - Missing image fallback
 * - Social media platform icons
 * - Publishing time
 * - Post status
 * - Clickable post preview
 */

import { useState } from "react";
import useMediaObjectUrl from "../../hooks/useMediaObjectUrl";

import {
    Box,
    ButtonBase,
    Stack,
    Typography,
} from "@mui/material";

import {
    Image as ImageIcon,
} from "lucide-react";

import SocialPlatformIcon from
    "../common/SocialPlatformIcon";

import PostStatusChip from
    "../common/PostStatusChip";

import {
    formatPublishingTime,
} from "../../utils/dateUtils";

/**
 * Individual planner post card.
 */
function PlannerPostCard({
    post,
    onSelect,
    compact = false,
}) {
    // Store the source of an image that failed to load
    const [failedImage, setFailedImage] =
        useState(null);

    const { url } = useMediaObjectUrl(post.media);
    const image = post.media?.type?.startsWith("image/") ? url : "";

    // Determine whether the image can be displayed
    const showImage =
        Boolean(image) &&
        failedImage !== image;

    return (
        <ButtonBase
            component="button"

            type="button"

            onClick={() => onSelect(post)}

            aria-label={`Preview ${post.title}`}

            sx={{
                width: "100%",

                minWidth: 0,

                display: "block",

                textAlign: "left",

                borderRadius: "9px",

                p: compact ? 0.5 : 0.75,

                transition:
                    "background-color 180ms ease, " +
                    "box-shadow 180ms ease",

                "&:hover": {
                    backgroundColor: "#FFF9EC",

                    boxShadow:
                        "0 3px 10px rgba(15, 23, 42, 0.07)",
                },

                "&:focus-visible": {
                    outline: "2px solid #B98A2D",
                    outlineOffset: "2px",
                },
            }}
        >
            <Stack
                spacing={compact ? 0.5 : 1} sx={{ alignItems: "center" }}> 
                {/* Promotional flyer */}
                <Box
                    sx={{
                        width: "100%",

                        aspectRatio: compact
                            ? "3 / 2"
                            : "2 / 3",

                        overflow: "hidden",

                        borderRadius: "7px",

                        backgroundColor: "#F1F5F9",

                        display: "flex",

                        alignItems: "center",

                        justifyContent: "center",
                    }}
                >
                    {showImage ? (
                        <Box
                            component="img"

                            src={image}

                            alt={post.title}

                            loading="lazy"

                            onError={() =>
                                setFailedImage(image)
                            }

                            sx={{
                                display: "block",

                                width: "100%",
                                height: "100%",

                                // Preserve the complete flyer
                                objectFit: "contain",
                            }}
                        />
                    ) : (
                        // Display a fallback when the
                        // local flyer is unavailable
                        <Stack
                            spacing={1}

                            sx={{ alignItems: "center", justifyContent: "center", 
                                p: 1,
                                color: "#94A3B8",
                                textAlign: "center",
                            }}
                        >
                            <ImageIcon size={26} />

                            <Typography
                                sx={{
                                    fontSize: "0.65rem",
                                }}
                            >
                                {post.media?.type?.startsWith("video/") ? "Video" : "No image"}
                            </Typography>
                        </Stack>
                    )}
                </Box>

                {/* Post title */}
                <Typography
                    title={post.title}

                    sx={{
                        width: "100%",

                        fontSize: compact
                            ? "0.65rem"
                            : "0.72rem",

                        fontWeight: 600,

                        textAlign: "center",

                        color: "#101828",

                        lineHeight: 1.4,

                        height: compact ? "auto" : "2.8em", // Reserve two title lines

                        display: "-webkit-box",

                        WebkitLineClamp: 2,

                        WebkitBoxOrient: "vertical",

                        overflow: "hidden",

                        overflowWrap: "anywhere",
                    }}
                >
                    {post.title}
                </Typography>

                {/* Short promotional description */}
                {!compact && (
                    <Typography
                        sx={{
                            fontSize: "0.65rem",

                            color: "#475569",

                            lineHeight: 1.45,

                            textAlign: "center",

                            width: "100%",
                            height: "4.35em", // Reserve exactly three lines

                            display: "-webkit-box",

                            WebkitLineClamp: 3,

                            WebkitBoxOrient: "vertical",

                            overflow: "hidden",
                        }}
                    >
                        {post.description}
                    </Typography>
                )}

                {/* Publishing time */}
                <Typography
                    sx={{
                        fontSize: compact
                            ? "0.65rem"
                            : "0.78rem",

                        fontWeight: 700,

                        color: "#101828",

                        whiteSpace: "nowrap",
                    }}
                >
                    {formatPublishingTime(post.time)}
                </Typography>

                {/* Social media platforms */}
                <Stack
                    direction="row"

                    useFlexGap
                    sx={{ alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 0.5,  minHeight: compact ? 15 : 19 }}
                >
                    {(post.platforms || []).map(
                        (platform) => (
                            <SocialPlatformIcon
                                key={platform}

                                platform={platform}

                                size={compact ? 15 : 19}
                            />
                        )
                    )}
                </Stack>

                {/* Publishing status */}
                <PostStatusChip
                    status={post.status}
                    compact
                />
            </Stack>
        </ButtonBase>
    );
}

export default PlannerPostCard;

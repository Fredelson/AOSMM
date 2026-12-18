
/**
 * AOSMM Post Preview Dialog
 *
 * Displays complete promotional post information.
 *
 * This dialog is read-only during frontend
 * development. Editing and publishing will
 * be implemented in later modules.
 */

import { useState } from "react";

import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    IconButton,
    Stack,
    Typography,
} from "@mui/material";

import {
    X,
    CalendarDays,
    Clock,
    Image as ImageIcon,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import dayjs from "dayjs";

import SocialPlatformIcon from
    "../common/SocialPlatformIcon";

import PostStatusChip from
    "../common/PostStatusChip";

import {
    formatPublishingTime,
} from "../../utils/dateUtils";

/**
 * Reusable post preview dialog.
 */
function PostPreviewDialog({
    open,
    post,
    onClose,
}) {
    // React Router navigation
    const navigate = useNavigate();

    // Track a missing or invalid image
    const [failedImage, setFailedImage] =
        useState(null);

    // No dialog content when no post is selected
    if (!post) {
        return null;
    }

    // Determine whether the image is available
    const showImage =
        Boolean(post.image) &&
        failedImage !== post.image;

    /**
     * Navigate to the Manage Posts module.
     *
     * Actual post filtering will be implemented
     * when we develop the Manage Posts page.
     */
    const handleManagePost = () => {
        onClose();

        navigate(
            `/manage-posts?postId=${
                encodeURIComponent(post.id)
            }`
        );
    };

    return (
        <Dialog
            open={open}

            onClose={onClose}

            maxWidth="md"

            fullWidth

            aria-labelledby="post-preview-title"

            slotProps={{
                paper: {
                    sx: {
                        borderRadius: "16px",
                    },
                },
            }}
        >
            {/* Dialog heading */}
            <DialogTitle
                id="post-preview-title"

                sx={{
                    display: "flex",

                    alignItems: "center",

                    justifyContent: "space-between",

                    fontWeight: 700,
                }}
            >
                Post Preview

                <IconButton
                    onClick={onClose}
                    aria-label="Close post preview"
                >
                    <X size={22} />
                </IconButton>
            </DialogTitle>

            <Divider />

            {/* Dialog content */}
            <DialogContent
                sx={{
                    p: {
                        xs: 2,
                        md: 3,
                    },
                }}
            >
                <Box
                    sx={{
                        display: "grid",

                        gridTemplateColumns: {
                            xs: "minmax(0, 1fr)",

                            sm:
                                "minmax(0, 0.9fr) " +
                                "minmax(0, 1.1fr)",
                        },

                        gap: 3,
                    }}
                >
                    {/* Complete promotional flyer */}
                    <Box
                        sx={{
                            minWidth: 0,

                            minHeight: 220,

                            backgroundColor: "#F8FAFC",

                            borderRadius: "12px",

                            overflow: "hidden",

                            display: "flex",

                            alignItems: "center",

                            justifyContent: "center",
                        }}
                    >
                        {showImage ? (
                            <Box
                                component="img"

                                src={post.image}

                                alt={post.title}

                                onError={() =>
                                    setFailedImage(post.image)
                                }

                                sx={{
                                    width: "100%",

                                    maxHeight: 500,

                                    objectFit: "contain",
                                }}
                            />
                        ) : (
                            <Stack
                                spacing={1} sx={{ alignItems: "center", color: "#94A3B8" }}> 
                                <ImageIcon size={48} />

                                <Typography variant="body2">
                                    Flyer unavailable
                                </Typography>
                            </Stack>
                        )}
                    </Box>

                    {/* Post information */}
                    <Stack spacing={2.25}>
                        {/* Post title */}
                        <Typography
                            variant="h6"

                            sx={{
                                fontWeight: 700,
                                color: "#101828",
                            }}
                        >
                            {post.title}
                        </Typography>

                        {/* Status and content type */}
                        <Stack
                            direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}> 
                            <PostStatusChip
                                status={post.status}
                            />

                            <Typography
                                variant="caption"
                                color="text.secondary"
                            >
                                {post.type || "Post"}
                            </Typography>
                        </Stack>

                        <Divider />

                        {/* Publishing date */}
                        <Stack
                            direction="row"
                            spacing={1.5} sx={{ alignItems: "center" }}> 
                            <CalendarDays
                                size={21}
                                color="#B98A2D"
                            />

                            <Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                >
                                    Publishing date
                                </Typography>

                                <Typography
                                    variant="body2"
                                    fontWeight={600}
                                >
                                    {dayjs(post.date).format(
                                        "dddd, MMMM D, YYYY"
                                    )}
                                </Typography>
                            </Box>
                        </Stack>

                        {/* Publishing time */}
                        <Stack
                            direction="row"
                            spacing={1.5} sx={{ alignItems: "center" }}> 
                            <Clock
                                size={21}
                                color="#B98A2D"
                            />

                            <Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                >
                                    Publishing time
                                </Typography>

                                <Typography
                                    variant="body2"
                                    fontWeight={600}
                                >
                                    {formatPublishingTime(
                                        post.time
                                    )} · Dubai time
                                </Typography>
                            </Box>
                        </Stack>

                        {/* Social media platforms */}
                        <Box>
                            <Typography
                                variant="caption"
                                color="text.secondary"
                            >
                                Social media platforms
                            </Typography>

                            <Stack
                                direction="row"

                                sx={{ flexWrap: "wrap", gap: 1.5,  mt: 1 }}
                            >
                                {(post.platforms || []).map(
                                    (platform) => (
                                        <Stack
                                            key={platform}

                                            direction="row"

                                            spacing={0.75} sx={{ alignItems: "center" }}> 
                                            <SocialPlatformIcon
                                                platform={platform}
                                                size={22}
                                            />

                                            <Typography
                                                variant="body2"

                                                sx={{
                                                    textTransform:
                                                        "capitalize",
                                                }}
                                            >
                                                {platform}
                                            </Typography>
                                        </Stack>
                                    )
                                )}
                            </Stack>
                        </Box>

                        {/* Post caption */}
                        <Box>
                            <Typography
                                variant="subtitle2"

                                sx={{
                                    fontWeight: 700,
                                    mb: 1,
                                }}
                            >
                                Caption
                            </Typography>

                            <Box
                                sx={{
                                    p: 2,

                                    border: "1px solid #E2E8F0",

                                    borderRadius: "10px",

                                    backgroundColor: "#F8FAFC",
                                }}
                            >
                                <Typography
                                    variant="body2"

                                    sx={{
                                        lineHeight: 1.8,

                                        whiteSpace: "pre-wrap",

                                        overflowWrap: "anywhere",
                                    }}
                                >
                                    {post.caption ||
                                        "No caption provided."}
                                </Typography>
                            </Box>
                        </Box>

                        {/* Development notice */}
                        <Typography
                            variant="caption"
                            color="text.secondary"
                        >
                            Sample post · Frontend preview only
                        </Typography>
                    </Stack>
                </Box>
            </DialogContent>

            <Divider />

            {/* Dialog actions */}
            <DialogActions
                sx={{
                    p: 2,
                    gap: 1,
                }}
            >
                <Button
                    variant="outlined"

                    onClick={onClose}

                    sx={{
                        textTransform: "none",

                        color: "#475569",

                        borderColor: "#CBD5E1",
                    }}
                >
                    Close
                </Button>

                <Button
                    variant="contained"

                    onClick={handleManagePost}

                    sx={{
                        textTransform: "none",

                        fontWeight: 600,

                        color: "#FFFFFF",

                        backgroundColor: "#B98A2D",

                        "&:hover": {
                            backgroundColor: "#A87920",
                        },
                    }}
                >
                    Manage Posts
                </Button>
            </DialogActions>
        </Dialog>
    );
}

export default PostPreviewDialog;

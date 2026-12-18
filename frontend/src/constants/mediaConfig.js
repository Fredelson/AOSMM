/**
 * AOSMM Media Configuration
 *
 * Development Step 7.5.
 *
 * Centralized configuration for supported
 * media formats, file sizes and content types.
 *
 * These are application-level restrictions.
 * Platform-specific restrictions will be
 * implemented in Step 7.11.
 */

import { CONTENT_TYPES } from "./contentTypes";

// Number of bytes in one MiB.
export const MB = 1024 * 1024;

// Supported image formats.
export const IMAGE_ACCEPT = {
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"],
};

// Supported video formats.
export const VIDEO_ACCEPT = {
    "video/mp4": [".mp4"],
    "video/quicktime": [".mov"],
    "video/webm": [".webm"],
};

// All supported media formats.
export const MEDIA_ACCEPT = {
    ...IMAGE_ACCEPT,
    ...VIDEO_ACCEPT,
};

// Maximum file sizes.
export const MEDIA_LIMITS = Object.freeze({
    MAX_IMAGE_SIZE: 10 * MB,
    MAX_VIDEO_SIZE: 100 * MB,
    MAX_POST_FILES: 10,
    MAX_STORY_FILES: 10,
    MAX_REEL_FILES: 1,
});

/**
 * Media restrictions for each content type.
 */
export const CONTENT_MEDIA_RULES = {
    [CONTENT_TYPES.POST]: {
        accept: MEDIA_ACCEPT,
        maxFiles: MEDIA_LIMITS.MAX_POST_FILES,
        minFiles: 0,
        description: "Upload up to 10 images or videos.",
    },

    [CONTENT_TYPES.STORY]: {
        accept: MEDIA_ACCEPT,
        maxFiles: MEDIA_LIMITS.MAX_STORY_FILES,
        minFiles: 1,
        description: "Upload up to 10 images or videos.",
    },

    [CONTENT_TYPES.REEL]: {
        accept: VIDEO_ACCEPT,
        maxFiles: MEDIA_LIMITS.MAX_REEL_FILES,
        minFiles: 1,
        description: "Upload one video for your Reel.",
    },
};

/**
 * Retrieve media rules for the selected content type.
 */
export function getMediaRules(contentType) {
    return (
        CONTENT_MEDIA_RULES[contentType] ??
        CONTENT_MEDIA_RULES[CONTENT_TYPES.POST]
    );
}
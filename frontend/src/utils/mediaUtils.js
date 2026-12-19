/**
 * AOSMM Media Utilities
 *
 * Development Step 7.5.
 *
 * Reusable media helper functions.
 *
 * Responsibilities:
 * - Identify image and video files.
 * - Format file sizes.
 * - Validate file formats and sizes.
 * - Prevent duplicate files.
 * - Validate selected media collections.
 */

import {
    IMAGE_ACCEPT,
    VIDEO_ACCEPT,
    MEDIA_LIMITS,
    getMediaRules,
} from "../constants/mediaConfig";

/**
 * Verify that a value is a browser File object.
 */
export function isBrowserFile(file) {
    return (
        typeof File !== "undefined" &&
        (file instanceof File || (file?.remote===true && typeof file.mediaId==="string" && typeof file.name==="string" && Number.isFinite(file.size)))
    );
}

/**
 * Retrieve a lowercase file extension.
 */
export function getFileExtension(file) {
    const name = file?.name ?? "";
    const dotIndex = name.lastIndexOf(".");

    return dotIndex >= 0
        ? name.slice(dotIndex).toLowerCase()
        : "";
}

/**
 * Check a file against supported MIME types
 * and file extensions.
 *
 * Some operating systems return an empty MIME
 * type, so extension matching is used as a
 * fallback in that situation.
 */
export function matchesMediaFormat(file, formats) {
    if (!isBrowserFile(file)) {
        return false;
    }

    const extension = getFileExtension(file);

    if (file.type) {
        return Boolean(
            formats[file.type]?.includes(extension)
        );
    }

    return Object.values(formats)
        .flat()
        .includes(extension);
}

/**
 * Determine whether the file is an image.
 */
export function isImageFile(file) {
    return matchesMediaFormat(file, IMAGE_ACCEPT);
}

/**
 * Determine whether the file is a video.
 */
export function isVideoFile(file) {
    return matchesMediaFormat(file, VIDEO_ACCEPT);
}

/**
 * Return a readable media type.
 */
export function getMediaType(file) {
    if (isImageFile(file)) {
        return "image";
    }

    if (isVideoFile(file)) {
        return "video";
    }

    return "unknown";
}

/**
 * Format a file size for display.
 *
 * Example:
 * 1048576 bytes becomes 1 MB.
 */
export function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) {
        return "0 B";
    }

    const units = ["B", "KB", "MB", "GB"];

    const index = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1
    );

    const size = bytes / Math.pow(1024, index);

    return `${Number(size.toFixed(2))} ${units[index]}`;
}

/**
 * Generate a metadata-based file identifier.
 *
 * Used to prevent selecting the same local
 * file multiple times.
 *
 * This is not a cryptographic file hash.
 */
export function getFileKey(file) {
    if(file?.remote===true)return file.mediaId;
    return JSON.stringify([
        file.name,
        file.size,
        file.lastModified,
    ]);
}

/**
 * Validate an individual media file.
 *
 * Returns null when valid.
 * Returns an error message when invalid.
 */
export function validateMediaFile(file, contentType) {
    if (!isBrowserFile(file)) {
        return "Invalid media file.";
    }

    const rules = getMediaRules(contentType);

    // Check for unsupported file formats.
    if (!matchesMediaFormat(file, rules.accept)) {
        return "This file format is not supported for the selected content type.";
    }

    // Reject empty files.
    if (file.size === 0) {
        return "Empty files are not supported.";
    }

    // Apply image size restrictions.
    if (
        isImageFile(file) &&
        file.size > MEDIA_LIMITS.MAX_IMAGE_SIZE
    ) {
        return "Image files must not exceed 10 MB.";
    }

    // Apply video size restrictions.
    if (
        isVideoFile(file) &&
        file.size > MEDIA_LIMITS.MAX_VIDEO_SIZE
    ) {
        return "Video files must not exceed 100 MB.";
    }

    return null;
}

/**
 * Validate the entire selected media collection.
 *
 * Used by our Zod validation schema.
 */
export function validateMediaCollection(
    files,
    contentType
) {
    const rules = getMediaRules(contentType);

    if (!Array.isArray(files)) {
        return "Invalid media collection.";
    }

    // Check minimum required media.
    if (files.length < rules.minFiles) {
        return "Please select the required media for this content type.";
    }

    // Check maximum allowed media.
    if (files.length > rules.maxFiles) {
        return `A maximum of ${rules.maxFiles} media file(s) is allowed.`;
    }

    const existingKeys = new Set();

    // Validate each selected file.
    for (const file of files) {
        const error = validateMediaFile(
            file,
            contentType
        );

        if (error) {
            return `${file?.name ?? "File"}: ${error}`;
        }

        const key = getFileKey(file);

        if (existingKeys.has(key)) {
            return `Duplicate file detected: ${file.name}`;
        }

        existingKeys.add(key);
    }

    return null;
}
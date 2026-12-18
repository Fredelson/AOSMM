/**
 * AOSMM Content Type Constants
 *
 * Centralized definitions for supported
 * social media content types.
 *
 * Reusable across:
 * - Create Content wizard.
 * - Media validation.
 * - Social media preview.
 * - Platform selection.
 * - Scheduling.
 * - Manage Posts.
 *
 * Development Step 7.3.
 */

// Supported internal content type identifiers.
export const CONTENT_TYPES = Object.freeze({
    POST: "post",
    STORY: "story",
    REEL: "reel",
});

// Default selection for new content.
export const DEFAULT_CONTENT_TYPE =
    CONTENT_TYPES.POST;

// Supported content type options.
export const CONTENT_TYPE_OPTIONS = [
    {
        id: CONTENT_TYPES.POST,
        label: "Post",
        description: "Standard social media post",
    },
    {
        id: CONTENT_TYPES.STORY,
        label: "My Day / Story",
        description: "Temporary story content",
    },
    {
        id: CONTENT_TYPES.REEL,
        label: "Reel",
        description: "Short-form video content",
    },
];

/**
 * Validate a content type identifier.
 *
 * Returns true when the supplied value
 * matches a supported content type.
 */
export function isValidContentType(value) {
    return Object.values(CONTENT_TYPES)
        .includes(value);
}

/**
 * Return the display label for a content type.
 *
 * Example:
 * "story" becomes "My Day / Story".
 */
export function getContentTypeLabel(value) {

    // Find the matching content type.
    const contentType = CONTENT_TYPE_OPTIONS.find(
        (item) => item.id === value
    );

    // Return the label or a safe fallback.
    return contentType?.label ?? "Unknown";
}
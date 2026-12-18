/**
 * AOSMM Content Form Constants
 *
 * Step 7.4:
 * - Centralized form configuration.
 * - Content title restrictions.
 * - Default content type and title.
 *
 * Step 7.5:
 * - Default media collection.
 *
 * Future steps will extend this form with
 * captions, platforms and scheduling.
 */

import {
    DEFAULT_CONTENT_TYPE,
} from "./contentTypes";

/**
 * Centralized form field restrictions.
 */
export const CONTENT_FORM_LIMITS = Object.freeze({
    TITLE_MIN_LENGTH: 1,
    TITLE_MAX_LENGTH: 100,
    // Temporary application limit; platform limits come later.
    CAPTION_MAX_LENGTH: 5000,
});

/**
 * Default values for a new content form.
 *
 * Media starts as an empty array.
 * Selected browser File objects will be
 * stored inside this array.
 */
export const DEFAULT_CONTENT_FORM_VALUES =
    Object.freeze({
        contentType: DEFAULT_CONTENT_TYPE,
        title: "",
        caption: "",
        platformCaptions: {},
        campaign: "",
        expiresOn: "",
        media: Object.freeze([]),
        // Selected platform IDs are preserved between wizard steps.
        platforms: Object.freeze([]),
        // Dubai local wall-clock scheduling fields.
        scheduleMode: "later",
        scheduleDate: "",
        scheduleTime: "",
        timezone: "Asia/Dubai",
    });

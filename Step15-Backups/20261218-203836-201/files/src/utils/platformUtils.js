/** Shared application-level platform eligibility and selection validation. */
import { PLATFORM_IDS } from "../constants/platforms";
import { CONTENT_TYPES } from "../constants/contentTypes";
import { validateMediaCollection } from "./mediaUtils";

// These are MVP rules, not official social network API restrictions.
export function getPlatformError(id, contentType, media) {
    if (!PLATFORM_IDS.includes(id)) return "Unsupported platform.";
    if (validateMediaCollection(media, contentType)) return "Correct your media in the Content step first.";
    if (id === "tiktok" && contentType === CONTENT_TYPES.STORY) return "TikTok Stories are not enabled in this MVP.";
    if (id !== "facebook" && media.length === 0) return "Add an image or video in the Content step.";
    return null;
}

export function validatePlatformSelection(platforms, contentType, media) {
    if (!Array.isArray(platforms) || !platforms.length) return "Select at least one platform.";
    if (new Set(platforms).size !== platforms.length) return "Duplicate platforms are not allowed.";
    for (const id of platforms) {
        const error = getPlatformError(id, contentType, media);
        if (error) return `${id}: ${error}`;
    }
    return null;
}

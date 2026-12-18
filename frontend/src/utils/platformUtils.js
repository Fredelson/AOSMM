/** Shared application-level platform preflight. Official API validation must
 * run again on the backend against the authorized account and content format. */
import { PLATFORM_IDS, PLATFORM_BY_ID } from "../constants/platforms";
import { CONTENT_TYPES } from "../constants/contentTypes";
import { validateMediaCollection } from "./mediaUtils";

// An absent or empty override inherits the common caption.
export function platformCaption(values, id) {
    return values?.platformCaptions?.[id]?.trim() ? values.platformCaptions[id] : values?.caption || "";
}
export function getPlatformError(id, contentType, media, values = {}) {
    if (!PLATFORM_IDS.includes(id)) return "Unsupported platform.";
    if (validateMediaCollection(media, contentType)) return "Correct your media in the Content step first.";
    if (id === "tiktok" && contentType === CONTENT_TYPES.STORY) return "TikTok Stories are not enabled in this MVP.";
    if (["threads","x"].includes(id) && contentType !== CONTENT_TYPES.POST) return "This platform is available for Post planning only.";
    if (["instagram","tiktok"].includes(id) && !media.length) return "Add an image or video in the Content step.";
    // Local conservative code-point limit; X's official weighted count is a backend check.
    const count = Array.from(platformCaption(values,id)).length;
    if (count > PLATFORM_BY_ID[id].captionLimit) return `Caption exceeds the local ${PLATFORM_BY_ID[id].captionLimit}-character limit. Add a shorter platform caption.`;
    return null;
}
export function validatePlatformSelection(platforms, contentType, media, values = {}) {
    if (!Array.isArray(platforms) || !platforms.length) return "Select at least one platform.";
    if (new Set(platforms).size !== platforms.length) return "Duplicate platforms are not allowed.";
    for (const id of platforms) {
        const error = getPlatformError(id, contentType, media, values);
        if (["threads","x"].includes(id)&&!media?.length&&!platformCaption(values,id).trim()) return `${PLATFORM_BY_ID[id].name}: Add text or media before submission.`;
        if (error) return `${PLATFORM_BY_ID[id]?.name || id}: ${error}`;
    }
    return null;
}

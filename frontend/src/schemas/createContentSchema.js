/**
 * AOSMM Create Content Validation Schema
 *
 * Step 7.4:
 * - Content type validation.
 * - Required content title.
 * - Maximum title length.
 *
 * Step 7.5:
 * - Media collection validation.
 * - File format and size validation.
 * - Content type-specific restrictions.
 * - Duplicate media prevention.
 *
 * Frontend only.
 */

import { z } from "zod";
import { validateSchedule } from "../utils/scheduleUtils";
import { PLATFORM_IDS } from "../constants/platforms";
import { validatePlatformSelection } from "../utils/platformUtils";

import {
    CONTENT_TYPES,
} from "../constants/contentTypes";

import {
    CONTENT_FORM_LIMITS,
} from "../constants/contentForm";

import {
    isBrowserFile,
    validateMediaCollection,
} from "../utils/mediaUtils";

/**
 * Centralized Create Content validation schema.
 */
const contentFields = z
    .object({

        /**
         * Validate the selected content type.
         */
        contentType: z.enum([
            CONTENT_TYPES.POST,
            CONTENT_TYPES.STORY,
            CONTENT_TYPES.REEL,
        ]),

        /**
         * Validate the content title.
         *
         * Preserve the existing Step 7.4
         * validation behavior.
         */
        title: z
            .string()
            .max(
                CONTENT_FORM_LIMITS.TITLE_MAX_LENGTH,
                `Content title must not exceed ${
                    CONTENT_FORM_LIMITS.TITLE_MAX_LENGTH
                } characters.`
            )
            .trim()
            .min(
                CONTENT_FORM_LIMITS.TITLE_MIN_LENGTH,
                "Content title is required."
            ),

        /**
         * Validate browser File objects.
         *
         * The custom validator avoids accessing
         * the File constructor in unsupported
         * environments during module loading.
         */
        // Optional caption: preserve whitespace and line breaks.
        caption: z.string().max(
            CONTENT_FORM_LIMITS.CAPTION_MAX_LENGTH,
            `Caption must not exceed ${CONTENT_FORM_LIMITS.CAPTION_MAX_LENGTH} characters.`
        ),

        // Optional fields preserve compatibility with every Step 14 record.
        campaign: z.string().trim().max(100).optional(),
        expiresOn: z.string().optional(),
        platformCaptions: z.partialRecord(z.enum(PLATFORM_IDS), z.string().max(5000)).optional(),
        media: z.array(
            z.custom(
                isBrowserFile,
                {
                    message: "Invalid media file.",
                }
            )
        ),
    });

/** Shared media validation for both step and complete schemas. */
function refineMedia(values, context) {
    const mediaError = validateMediaCollection(values.media, values.contentType);
    if (mediaError) context.addIssue({ code: "custom", path: ["media"], message: mediaError });
}

// Content-only validation avoids blocking step one on empty platforms.
export const contentStepSchema = contentFields.superRefine(refineMedia);

// Keep platform validation independent of the unfinished scheduling step.
const platformFields = contentFields.extend({
    platforms: z.array(z.enum(PLATFORM_IDS)),
});
function refinePlatforms(values, context) {
    refineMedia(values, context);
    const error = validatePlatformSelection(values.platforms, values.contentType, values.media, values);
    if (error) context.addIssue({ code: "custom", path: ["platforms"], message: error });
}
export const platformStepSchema = platformFields.superRefine(refinePlatforms);

// Complete form schema, including scheduling and mandatory Dubai timezone.
export const createContentSchema = platformFields.extend({
    scheduleMode: z.enum(["later", "afterApproval"]),
    scheduleDate: z.string(),
    scheduleTime: z.string(),
    timezone: z.literal("Asia/Dubai"),
}).superRefine((values, context) => {
    refinePlatforms(values, context);
    const error = validateSchedule(values);
    if (error) context.addIssue({ code: "custom", path: [error.field], message: error.message });
});

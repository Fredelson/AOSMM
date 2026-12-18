/**
 * AOSMM - Quick Actions Data
 *
 * Alpha Omega Social Media Marketing Manager
 *
 * Centralized configuration for the dashboard
 * Quick Actions section.
 *
 * Each action contains:
 *
 * - Unique identifier
 * - Action title
 * - Action description
 * - Icon identifier
 * - Navigation route
 * - Optional navigation state
 * - Highlighted appearance
 *
 * Keeping this configuration separate makes
 * the component reusable and maintainable.
 *
 * Development phase:
 * Frontend only.
 */

export const quickActionsData = [
    {
        // Create a new social media post
        id: "create-content",

        title: "Create Content",

        description: "Design a new post",

        icon: "create",

        // Existing content creation route
        route: "/create-content",

        // Navigation information for future use
        state: {
            mode: "manual",
            source: "dashboard",
        },

        // Highlight the primary action
        highlighted: true,
    },

    {
        // Generate social media content using AI
        id: "generate-ai",

        title: "Generate with AI",

        description: "Create content ideas",

        icon: "ai",

        // Navigate to the content creation module
        route: "/create-content",

        // Future content creation page can read
        // this state to activate AI mode
        state: {
            mode: "ai",
            source: "dashboard",
        },

        highlighted: false,
    },

    {
        // Schedule a social media post
        id: "schedule-post",

        title: "Schedule Post",

        description: "Pick a date and time",

        icon: "calendar",

        // Navigate to the calendar module
        route: "/calendar",

        state: {
            action: "schedule",
            source: "dashboard",
        },

        highlighted: false,
    },

    {
        // Upload flyers, images, or videos
        id: "upload-media",

        title: "Upload Media",

        description: "Add flyers, photos or videos",

        icon: "media",

        // Navigate to the media library
        route: "/media-library",

        state: {
            action: "upload",
            source: "dashboard",
        },

        highlighted: false,
    },
];

// Default export for flexible imports
export default quickActionsData;

/**
 * AOSMM Content Planner Sample Data
 *
 * Temporary frontend data for development.
 *
 * Later, this data will be retrieved from
 * the backend through the posts API.
 *
 * No posts are actually published.
 */

import {
    getWeekStart,
    formatDateKey,
} from "../utils/dateUtils";

// Generate sample dates for the current week
const weekStart = getWeekStart();

/**
 * Sample promotional posts.
 *
 * Each record contains:
 * - Unique post ID
 * - Post title
 * - Description
 * - Caption
 * - Flyer image
 * - Publishing date
 * - Publishing time
 * - Social media platforms
 * - Post type
 * - Publishing status
 */
export const plannerPosts = [
    {
        id: "post-001",

        title: "Dubai Desert Safari",

        description:
            "Adventure • Dune Bashing • BBQ Dinner",

        caption:
            "Experience the beauty of Dubai's golden dunes. " +
            "Enjoy an unforgettable desert adventure with " +
            "Alpha Omega Travel & Tourism.",

        image:
            "/images/flyers/dubai-desert-safari.jpg",

        date: formatDateKey(
            weekStart.add(0, "day")
        ),

        time: "10:00",

        platforms: [
            "facebook",
            "instagram",
        ],

        type: "Post",

        status: "scheduled",
    },

    {
        id: "post-002",

        title: "Discover Thailand",

        description:
            "Beaches • Islands • Culture",

        caption:
            "Discover beautiful beaches, tropical islands " +
            "and unforgettable experiences in Thailand.",

        image:
            "/images/flyers/thailand.jpg",

        date: formatDateKey(
            weekStart.add(1, "day")
        ),

        time: "11:30",

        platforms: [
            "instagram",
            "tiktok",
        ],

        type: "Post",

        status: "scheduled",
    },

    {
        id: "post-003",

        title: "Explore Vietnam",

        description:
            "Halong Bay • Hanoi • Ho Chi Minh",

        caption:
            "Explore Vietnam's breathtaking landscapes, " +
            "rich culture and incredible destinations.",

        image:
            "/images/flyers/vietnam.jpg",

        date: formatDateKey(
            weekStart.add(2, "day")
        ),

        time: "10:00",

        platforms: [
            "facebook",
            "instagram",
        ],

        type: "Post",

        status: "scheduled",
    },

    {
        id: "post-004",

        title: "Dubai Marina Experience",

        description:
            "Luxury • Sightseeing • Shopping",

        caption:
            "Discover the stunning skyline and luxury " +
            "experiences of Dubai Marina.",

        image:
            "/images/flyers/dubai-marina.jpg",

        date: formatDateKey(
            weekStart.add(3, "day")
        ),

        time: "14:00",

        platforms: [
            "tiktok",
            "whatsapp",
        ],

        type: "Post",

        status: "scheduled",
    },

    {
        id: "post-005",

        title: "Island Getaway",

        description:
            "Private Tours • Crystal Waters",

        caption:
            "Escape to paradise and enjoy crystal-clear " +
            "waters, beautiful beaches and island adventures.",

        image:
            "/images/flyers/island-getaway.jpg",

        date: formatDateKey(
            weekStart.add(4, "day")
        ),

        time: "10:30",

        platforms: [
            "facebook",
            "instagram",
        ],

        type: "Post",

        status: "scheduled",
    },

    {
        id: "post-006",

        title: "Thailand Temple Tour",

        description:
            "Culture • History • Local Experience",

        caption:
            "Discover Thailand's remarkable temples, " +
            "traditional culture and historic landmarks.",

        image:
            "/images/flyers/thailand-temple.jpg",

        date: formatDateKey(
            weekStart.add(5, "day")
        ),

        time: "11:00",

        platforms: [
            "instagram",
            "tiktok",
        ],

        type: "Post",

        status: "scheduled",
    },

    {
        id: "post-007",

        title: "Discover Dubai",

        description:
            "Tours • Attractions • Shopping",

        caption:
            "Explore Dubai's iconic attractions and " +
            "unforgettable city experiences with your " +
            "trusted travel buddy in Dubai.",

        image:
            "/images/flyers/discover-dubai.jpg",

        date: formatDateKey(
            weekStart.add(6, "day")
        ),

        time: "16:00",

        platforms: [
            "facebook",
            "whatsapp",
        ],

        type: "Post",

        status: "scheduled",
    },
];

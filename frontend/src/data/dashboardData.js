
/**
 * AOSMM Dashboard Sample Data
 *
 * Contains temporary frontend data for:
 *
 * 1. Dashboard statistics
 * 2. Weekly content planner
 * 3. Today's publishing timeline
 * 4. Connected social media accounts
 * 5. Quick actions
 *
 * All data in this file is for demonstration only.
 * It will be replaced with API responses later.
 */

import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

import {
    POST_STATUS,
    PLATFORM,
    CONTENT_TYPE,
    ACCOUNT_STATUS,
    APP_TIMEZONE,
} from "../constants/dashboard";

// Enable Day.js timezone support
dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * Generate a date within the current Dubai week.
 *
 * Monday = day 0
 * Tuesday = day 1
 * Sunday = day 6
 */
function getWeekDate(dayOffset) {
    // Get the current date in Dubai
    const today = dayjs().tz(APP_TIMEZONE);

    // Calculate the number of days since Monday
    const daysSinceMonday = (today.day() + 6) % 7;

    // Calculate the start of the current week
    const monday = today
        .startOf("day")
        .subtract(daysSinceMonday, "day");

    // Return the requested date
    return monday
        .add(dayOffset, "day")
        .format("YYYY-MM-DD");
}

/**
 * Generate a scheduled date and time in Dubai.
 *
 * Returns an ISO date string with timezone information.
 */
function getScheduledDate(dayOffset, time) {
    const date = getWeekDate(dayOffset);

    return dayjs
        .tz(`${date} ${time}`, APP_TIMEZONE)
        .format();
}

/* =========================================
   1. DASHBOARD STATISTICS
========================================= */

export const dashboardStats = [
    {
        id: "scheduled",
        title: "Scheduled",
        value: 12,
        description: "Upcoming posts",
        icon: "calendar",
        trend: 33,
        trendDirection: "up",
        trendPositive: true,
        color: "#B98A2D",
        background: "#FFF4D9",
        route: "/manage-posts?status=scheduled",
    },

    {
        id: "published",
        title: "Published",
        value: 48,
        description: "This month",
        icon: "send",
        trend: 20,
        trendDirection: "up",
        trendPositive: true,
        color: "#B98A2D",
        background: "#FFF4D9",
        route: "/manage-posts?status=published",
    },

    {
        id: "drafts",
        title: "Drafts",
        value: 7,
        description: "In progress",
        icon: "file-text",
        trend: null,
        trendDirection: null,
        trendPositive: null,
        color: "#B98A2D",
        background: "#FFF4D9",
        route: "/manage-posts?status=draft",
    },

    {
        id: "failed",
        title: "Failed",
        value: 1,
        description: "Needs attention",
        icon: "triangle-alert",
        trend: 50,
        trendDirection: "down",

        // Fewer failed posts is an improvement
        trendPositive: true,

        color: "#B42318",
        background: "#FCE8DF",
        route: "/manage-posts?status=failed",
    },
];

/* =========================================
   2. WEEKLY CONTENT PLANNER
========================================= */

export const weeklyContent = [
    {
        id: "post-001",
        title: "Dubai Desert Safari",
        description: "Adventure, dune bashing and BBQ dinner",
        destination: "Dubai, UAE",
        image: null,
        imageFile: "dubai-desert-safari.jpg",
        scheduledAt: getScheduledDate(0, "10:00"),
        platforms: [
            PLATFORM.FACEBOOK,
            PLATFORM.INSTAGRAM,
        ],
        contentType: CONTENT_TYPE.POST,
        status: POST_STATUS.SCHEDULED,
        approved: true,
    },

    {
        id: "post-002",
        title: "Discover Thailand",
        description: "Beaches, islands and culture",
        destination: "Thailand",
        image: null,
        imageFile: "discover-thailand.jpg",
        scheduledAt: getScheduledDate(1, "11:30"),
        platforms: [
            PLATFORM.INSTAGRAM,
            PLATFORM.TIKTOK,
        ],
        contentType: CONTENT_TYPE.POST,
        status: POST_STATUS.SCHEDULED,
        approved: true,
    },

    {
        id: "post-003",
        title: "Explore Vietnam",
        description: "Ha Long Bay, Hanoi and Ho Chi Minh",
        destination: "Vietnam",
        image: null,
        imageFile: "explore-vietnam.jpg",
        scheduledAt: getScheduledDate(2, "10:00"),
        platforms: [
            PLATFORM.FACEBOOK,
            PLATFORM.INSTAGRAM,
        ],
        contentType: CONTENT_TYPE.POST,
        status: POST_STATUS.SCHEDULED,
        approved: true,
    },

    {
        id: "post-004",
        title: "Dubai Marina Experience",
        description: "Luxury, sightseeing and shopping",
        destination: "Dubai, UAE",
        image: null,
        imageFile: "dubai-marina.jpg",
        scheduledAt: getScheduledDate(3, "14:00"),
        platforms: [
            PLATFORM.TIKTOK,
            PLATFORM.WHATSAPP,
        ],
        contentType: CONTENT_TYPE.POST,
        status: POST_STATUS.SCHEDULED,
        approved: true,
    },

    {
        id: "post-005",
        title: "Island Getaway",
        description: "Private tours and crystal-clear waters",
        destination: "Thailand",
        image: null,
        imageFile: "island-getaway.jpg",
        scheduledAt: getScheduledDate(4, "10:30"),
        platforms: [
            PLATFORM.FACEBOOK,
            PLATFORM.INSTAGRAM,
        ],
        contentType: CONTENT_TYPE.POST,
        status: POST_STATUS.SCHEDULED,
        approved: true,
    },

    {
        id: "post-006",
        title: "Thailand Temple Tour",
        description: "Culture, history and local experiences",
        destination: "Thailand",
        image: null,
        imageFile: "thailand-temple-tour.jpg",
        scheduledAt: getScheduledDate(5, "11:00"),
        platforms: [
            PLATFORM.INSTAGRAM,
            PLATFORM.TIKTOK,
        ],
        contentType: CONTENT_TYPE.POST,
        status: POST_STATUS.SCHEDULED,
        approved: true,
    },

    {
        id: "post-007",
        title: "Discover Dubai",
        description: "Tours, attractions and shopping",
        destination: "Dubai, UAE",
        image: null,
        imageFile: "discover-dubai.jpg",
        scheduledAt: getScheduledDate(6, "16:00"),
        platforms: [
            PLATFORM.FACEBOOK,
            PLATFORM.WHATSAPP,
        ],
        contentType: CONTENT_TYPE.POST,
        status: POST_STATUS.SCHEDULED,
        approved: true,
    },
];

/* =========================================
   3. TODAY'S PUBLISHING TIMELINE
========================================= */

// Get today's date in Dubai
const today = dayjs()
    .tz(APP_TIMEZONE)
    .format("YYYY-MM-DD");

// Create a timestamp for today's sample timeline
function getTodayTime(time) {
    return dayjs
        .tz(`${today} ${time}`, APP_TIMEZONE)
        .format();
}

export const publishingTimeline = [
    {
        id: "timeline-001",
        title: "Content prepared",
        scheduledAt: getTodayTime("09:00"),
        status: POST_STATUS.APPROVED,
        completed: true,
        image: null,
        platforms: [],
    },

    {
        id: "timeline-002",
        title: "Dubai Marina Experience",
        scheduledAt: getTodayTime("14:00"),
        status: POST_STATUS.SCHEDULED,
        completed: false,
        image: null,
        platforms: [
            PLATFORM.TIKTOK,
            PLATFORM.WHATSAPP,
        ],
    },

    {
        id: "timeline-003",
        title: "Thailand Travel Tips",
        scheduledAt: getTodayTime("17:00"),
        status: POST_STATUS.PENDING,
        completed: false,
        image: null,
        platforms: [
            PLATFORM.FACEBOOK,
            PLATFORM.INSTAGRAM,
        ],
    },

    {
        id: "timeline-004",
        title: "Vietnam Highlights",
        scheduledAt: getTodayTime("19:00"),
        status: POST_STATUS.PENDING,
        completed: false,
        image: null,
        platforms: [
            PLATFORM.INSTAGRAM,
            PLATFORM.TIKTOK,
        ],
    },
];

/* =========================================
   4. CONNECTED SOCIAL MEDIA ACCOUNTS
========================================= */

export const connectedAccounts = [
    {
        id: "account-001",
        platform: PLATFORM.FACEBOOK,
        accountName: "Alpha Omega Travel",
        username: null,
        status: ACCOUNT_STATUS.CONNECTED,
        isDemo: true,
    },

    {
        id: "account-002",
        platform: PLATFORM.INSTAGRAM,
        accountName: "Alpha Omega Travel",
        username: "@alphaomegatravel",
        status: ACCOUNT_STATUS.CONNECTED,
        isDemo: true,
    },

    {
        id: "account-003",
        platform: PLATFORM.TIKTOK,
        accountName: "Alpha Omega Travel",
        username: "@alphaomegatravel",
        status: ACCOUNT_STATUS.CONNECTED,
        isDemo: true,
    },

    {
        id: "account-004",
        platform: PLATFORM.WHATSAPP,
        accountName: "Alpha Omega Travel",
        username: null,
        status: ACCOUNT_STATUS.PENDING,
        isDemo: true,
    },
];

/* =========================================
   5. DASHBOARD QUICK ACTIONS
========================================= */

export const quickActions = [
    {
        id: "create-content",
        title: "Create Content",
        description: "Design a new post",
        icon: "circle-plus",
        route: "/create-content",
        highlighted: true,
    },

    {
        id: "generate-ai",
        title: "Generate with AI",
        description: "Create content ideas",
        icon: "sparkles",
        route: "/create-content?mode=ai",
        highlighted: false,
    },

    {
        id: "schedule-post",
        title: "Schedule Post",
        description: "Pick a date and time",
        icon: "calendar",
        route: "/calendar?action=schedule",
        highlighted: false,
    },

    {
        id: "upload-media",
        title: "Upload Media",
        description: "Add flyers, photos or videos",
        icon: "image",
        route: "/media-library?action=upload",
        highlighted: false,
    },
];

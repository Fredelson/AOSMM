
/**
 * AOSMM Date Utilities
 *
 * Centralized date management functions.
 *
 * Used by:
 * - Dashboard Content Planner
 * - Calendar module
 * - Publishing scheduler
 *
 * All scheduling dates use Dubai time.
 */

import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import isoWeek from "dayjs/plugin/isoWeek";

// Enable the required Day.js plugins
dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isoWeek);

// Default application timezone
export const APP_TIMEZONE = "Asia/Dubai";

/**
 * Get today's date in Dubai.
 */
export function getToday() {
    return dayjs().tz(APP_TIMEZONE);
}

/**
 * Get the Monday of the selected week.
 */
export function getWeekStart(date = getToday()) {
    return dayjs(date)
        .startOf("isoWeek")
        .startOf("day");
}

/**
 * Return all seven days of the selected week.
 *
 * Monday is always the first day.
 */
export function getWeekDays(date = getToday()) {
    const start = getWeekStart(date);

    return Array.from(
        { length: 7 },
        (_, index) => start.add(index, "day")
    );
}

/**
 * Return the days required for a monthly calendar.
 *
 * Includes the previous and next month's days
 * when necessary to complete the calendar grid.
 */
export function getMonthDays(date = getToday()) {
    const month = dayjs(date);

    const start = month
        .startOf("month")
        .startOf("isoWeek");

    const end = month
        .endOf("month")
        .endOf("isoWeek");

    const totalDays =
        end.startOf("day").diff(start, "day") + 1;

    return Array.from(
        { length: totalDays },
        (_, index) => start.add(index, "day")
    );
}

/**
 * Convert a date into a consistent date key.
 *
 * Example: 2026-12-16
 */
export function formatDateKey(date) {
    return dayjs(date).format("YYYY-MM-DD");
}

/**
 * Format the selected week range.
 */
export function formatWeekRange(date) {
    const start = getWeekStart(date);
    const end = start.add(6, "day");

    // Handle weeks crossing different years
    if (start.year() !== end.year()) {
        return (
            `${start.format("MMM D, YYYY")} – ` +
            `${end.format("MMM D, YYYY")}`
        );
    }

    // Handle weeks within the same month
    if (start.month() === end.month()) {
        return (
            `${start.format("MMM D")} – ` +
            `${end.format("D, YYYY")}`
        );
    }

    // Handle weeks crossing different months
    return (
        `${start.format("MMM D")} – ` +
        `${end.format("MMM D, YYYY")}`
    );
}

/**
 * Format a 24-hour publishing time.
 *
 * Example: 14:00 becomes 2:00 PM
 */
export function formatPublishingTime(time) {
    if (!time) {
        return "Not scheduled";
    }

    const [hours, minutes] = time
        .split(":")
        .map(Number);

    // Validate the provided time
    if (
        !Number.isInteger(hours) ||
        !Number.isInteger(minutes) ||
        hours < 0 ||
        hours > 23 ||
        minutes < 0 ||
        minutes > 59
    ) {
        return "Invalid time";
    }

    return getToday()
        .hour(hours)
        .minute(minutes)
        .format("h:mm A");
}

/**
 * Determine whether a date represents today.
 */
export function isToday(date) {
    return dayjs(date).isSame(
        getToday(),
        "day"
    );
}

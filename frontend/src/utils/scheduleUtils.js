/** Dubai scheduling helpers. Dubai uses UTC+04:00 year-round. */
export function dubaiToday(now = Date.now()) {
    return new Date(now + 4 * 3600000).toISOString().slice(0, 10);
}

/** Convert a validated Dubai wall-clock date/time to an absolute instant. */
export function scheduleInstant(date, time) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
    const ms = Date.parse(`${date}T${time}:00+04:00`);
    if (!Number.isFinite(ms)) return null;
    if (new Date(ms + 4 * 3600000).toISOString().slice(0, 16) !== `${date}T${time}`) return null;
    return ms;
}

/** Shared validation; recheck against the clock at submission in Step 7.13. */
export function validateSchedule(values, now = Date.now()) {
    // Expiration is inclusive through the selected Dubai calendar day.
    if (values.expiresOn) {
        if (scheduleInstant(values.expiresOn,"23:59") === null) return {field:"expiresOn",message:"Enter a valid promotion expiry date."};
        if (values.expiresOn < dubaiToday(now)) return {field:"expiresOn",message:"This promotion has expired."};
        if (values.scheduleMode === "later" && values.scheduleDate > values.expiresOn) return {field:"scheduleDate",message:"Publishing cannot be scheduled after the promotion expires."};
    }
    if (values.scheduleMode === "afterApproval") return null;
    if (!values.scheduleDate) return { field: "scheduleDate", message: "Select a publishing date." };
    if (!values.scheduleTime) return { field: "scheduleTime", message: "Select a publishing time." };
    const ms = scheduleInstant(values.scheduleDate, values.scheduleTime);
    if (ms === null) return { field: "scheduleDate", message: "Enter a valid date and time." };
    if (ms <= now) return { field: "scheduleTime", message: "Publishing time must be in the future (Dubai time)." };
    return null;
}

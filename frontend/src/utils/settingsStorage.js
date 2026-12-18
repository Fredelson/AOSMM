/** Versioned local preferences; never store authentication secrets. */
import { branding } from "../config/branding";
export const defaults = {
    companyName: branding.companyName, email: branding.companyEmail, website: branding.website,
    phone: branding.phone, landline: branding.landline, location: branding.location, logo: "",
    primary: "#0B1D36", secondary: "#D4AF37", background: "#F5F7FA",
    facebook: "", instagram: "", tiktok: "", threads: "", x: "", publishingPaused: false, analyticsInterval: "6 hours", aiUrl: "http://localhost:11434", model: "",
    tone: "Professional and engaging", language: "English", hashtags: true,
    calendarView: "month", dateFormat: "DD/MM/YYYY", approvalAlerts: true,
    reminders: true, failureAlerts: true,
};
const key = "aosmm.settings.v1";
export function validateSettings(v) {
    if (!v.companyName.trim()) throw new Error("Company name is required.");
    if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) throw new Error("Enter a valid email address.");
    for (const field of ["website", "aiUrl"]) {
        if (!v[field] && field === "website") continue;
        let url; try { url = new URL(v[field]); } catch { throw new Error(`Invalid ${field} URL.`); }
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error(`Use a plain HTTP(S) ${field} URL without credentials or query parameters.`);
    }
    for (const field of ["primary", "secondary", "background"]) if (!/^#[0-9a-f]{6}$/i.test(v[field])) throw new Error("Colors must use six-digit HEX codes.");
    if (v.logo && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v.logo) || v.logo.length > 1500000)) throw new Error("Invalid or oversized logo.");
    if (!["month", "week", "day"].includes(v.calendarView)) throw new Error("Invalid calendar view.");
    if (!["1 hour","6 hours","24 hours"].includes(v.analyticsInterval) || typeof v.publishingPaused !== "boolean") throw new Error("Invalid automation preferences.");
    return v;
}
export function loadSettings() {
    try {
        const raw = JSON.parse(localStorage.getItem(key) || "null");
        const result = { ...defaults };
        for (const k of Object.keys(defaults)) if (typeof raw?.[k] === typeof defaults[k]) result[k] = raw[k];
        return { values: validateSettings(result), error: "" };
    } catch { return { values: { ...defaults }, error: "Saved settings could not be read. Defaults are shown; saving will replace the settings record only." }; }
}
export function saveSettings(values) {
    const clean = Object.fromEntries(Object.keys(defaults).map(k => [k, values[k]]));
    localStorage.setItem(key, JSON.stringify(validateSettings(clean)));
    return clean;
}

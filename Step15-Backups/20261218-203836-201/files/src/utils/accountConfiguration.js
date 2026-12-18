/** Public identifiers are planning preferences, never verified social logins. */
export const accountDefinitions = [
    { id: "facebook", platform: "Facebook", name: "Facebook", color: "#1877F2" },
    { id: "instagram", platform: "Instagram", name: "Instagram", color: "#E4405F" },
    { id: "tiktok", platform: "TikTok", name: "TikTok", color: "#111111" },
];
export function planningAccounts(settings) {
    return accountDefinitions.map(account => ({
        ...account,
        accountName: settings[account.id]?.trim() || "No identifier saved",
        status: settings[account.id]?.trim() ? "Configured locally" : "Not connected",
    }));
}

/**
 * AOSMM - Connected Accounts Sample Data
 *
 * Temporary social media account information.
 *
 * These records will be replaced with real account
 * information from the backend API in Phase 2.
 *
 * Connection statuses are simulated.
 */

export const connectedAccountsData = [
    {
        id: 1,
        platform: "Facebook",
        name: "Facebook",
        accountName: "Alpha Omega Travel",
        status: "Connected",
        color: "#1877F2",
    },
    {
        id: 2,
        platform: "Instagram",
        name: "Instagram",
        accountName: "@alphaomegatravel",
        status: "Connected",
        color: "#E4405F",
    },
    {
        id: 3,
        platform: "TikTok",
        name: "TikTok",
        accountName: "@alphaomegatravel",
        status: "Connected",
        color: "#111111",
    },
    {
        id: 4,
        platform: "WhatsApp",
        name: "WhatsApp (Business)",
        accountName: "Alpha Omega Travel",
        status: "Pending",
        color: "#25D366",
    },
];

// Default export for flexible component imports
export default connectedAccountsData;
/** Match Step 15 platform IDs. These are planning capabilities, not API permissions. */
export const PLATFORMS = Object.freeze([
    {id:"facebook",name:"Facebook"},
    {id:"instagram",name:"Instagram"},
    {id:"tiktok",name:"TikTok"},
    {id:"threads",name:"Threads"},
    {id:"x",name:"X (Twitter)"}
].map(Object.freeze));

export function platformCapabilities() {
    return PLATFORMS.map(platform=>({
        ...platform,
        planningSupported:true,
        connected:false,
        automaticPublishingEnabled:false,
        analyticsConnected:false,
        // X automatic usage is excluded under the zero-cost policy.
        ...(platform.id === "x" ? {manualOnly:true,reason:"PAID_API_DISABLED"} : platform.id === "tiktok" ? {manualOnly:true,reason:"INTERNAL_DIRECT_POST_NOT_ELIGIBLE"} : {reason:"PRIVATE_ADMIN_CONNECTION_STATUS"})
    }));
}

/** Single platform registry for all planning views. Limits are conservative local
 * preflight settings, not a claim of current API eligibility or authorization. */
export const PLATFORMS = Object.freeze([
    { id:"facebook", name:"Facebook", color:"#1877F2", tint:"#EAF3FF", captionLimit:5000, description:"Posts, stories and reels" },
    { id:"instagram", name:"Instagram", color:"#E4405F", tint:"#FCEAF1", captionLimit:2200, description:"Photos, videos, stories and reels" },
    { id:"tiktok", name:"TikTok", color:"#111827", tint:"#F1F5F9", captionLimit:2200, description:"Photo and video posts; story planning disabled" },
    { id:"threads", name:"Threads", color:"#151515", tint:"#F1F5F9", captionLimit:500, description:"Text, image or video posts" },
    { id:"x", name:"X (Twitter)", color:"#111827", tint:"#E8EEF6", captionLimit:280, description:"Post planning only; paid API disabled" },
].map(Object.freeze));
export const PLATFORM_IDS = Object.freeze(PLATFORMS.map(p=>p.id));
export const PLATFORM_LABELS = Object.freeze(Object.fromEntries(PLATFORMS.map(p=>[p.id,p.name])));
export const PLATFORM_BY_ID = Object.freeze(Object.fromEntries(PLATFORMS.map(p=>[p.id,p])));

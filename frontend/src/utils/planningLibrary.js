/** Reusable local text only. No external APIs, tokens or user-generated media. */
const PREFIX = "aosmm.template.v1.";
export function listTemplates() {
    const rows = [];
    for (let i=0;i<localStorage.length;i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(PREFIX)) continue;
        try {
            const value = JSON.parse(localStorage.getItem(key));
            if (value?.id === key.slice(PREFIX.length) && typeof value.name === "string" && typeof value.text === "string" && ["caption","hashtags"].includes(value.kind)) rows.push(value);
        } catch { /* Malformed individual entry does not erase other entries. */ }
    }
    return rows.sort((a,b)=>a.name.localeCompare(b.name));
}
export function storeTemplate(name, text, kind) {
    name = String(name).trim(); text = String(text).trim();
    if (!name || name.length>80 || !text || text.length>5000 || !["caption","hashtags"].includes(kind)) throw Error("Enter a name (1–80 characters) and text (1–5000 characters).");
    if (kind==="hashtags" && !text.split(/\s+/).every(tag=>/^#[\p{L}\p{N}_]+$/u.test(tag))) throw Error("Use space-separated hashtags beginning with #.");
    const value={id:crypto.randomUUID(),name,text,kind};
    localStorage.setItem(PREFIX+value.id,JSON.stringify(value));
    window.dispatchEvent(new Event("aosmm-templates"));
    return value;
}
export function removeTemplate(id) {
    localStorage.removeItem(PREFIX+id);
    window.dispatchEvent(new Event("aosmm-templates"));
}
export function subscribeTemplates(listener) {
    const update = event=>{if(event.type!=="storage" || event.key===null || event.key?.startsWith(PREFIX)) listener();};
    window.addEventListener("storage",update); window.addEventListener("aosmm-templates",update);
    return ()=>{window.removeEventListener("storage",update);window.removeEventListener("aosmm-templates",update);};
}

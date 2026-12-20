/** Step 11: responsive local settings, explicit save and reset. */
import { useState, useRef, lazy, Suspense } from "react";
import { Alert, Box, Button, Chip, Divider, FormControlLabel, MenuItem, Paper, Stack, Switch, Tab, Tabs, TextField, Typography } from "@mui/material";
import { PLATFORMS } from "../../constants/platforms";
import SocialPlatformIcon from "../../components/common/SocialPlatformIcon";
import { branding } from "../../config/branding";
import { defaults } from "../../utils/settingsStorage";
import useSettingsStore from "../../stores/useSettingsStore";
import LocalAiSettings from "../../components/settings/LocalAiSettings";
import SocialConnectionPanel from "../../components/settings/SocialConnectionPanel";
import {useSocialConnections} from "../../hooks/useSocialConnections";
import { useSearchParams, Link as RouterLink } from "react-router-dom";
import { UsersPage, ActivityPage } from "../auth/AccountPages";
const AutomationPage = lazy(() => import("../automation/AutomationPage"));

// Admin tools are embedded here; legacy routes remain protected for bookmarks.
const tabs = [
    ["branding", "Branding"],
    ["social-accounts", "Social Accounts"],
    ["ai", "AI Assistant"],
    ["automation", "Automation"],
    ["users", "User Management"],
    ["security", "Security & Audit"],
    ["general", "General"],
];
const localTabs = new Set(["branding","social-accounts","ai","general"]);
const panel = { p: { xs: 2, md: 3 }, borderRadius: 3, minWidth: 0 };
const fields = { display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "repeat(2,minmax(0,1fr))" }, gap: 2 };

export default function SettingsPage() {
    const [params] = useSearchParams();
    const settings = useSettingsStore();
    const [initial] = useState(() => ({values:settings.values,error:settings.error}));
    const [saved, setSaved] = useState(initial.values);
    const [draft, setDraft] = useState(initial.values);
    const [tab, setTab] = useState(() => tabs.some(([key])=>key===params.get("tab")) ? params.get("tab") : "branding");
    const [notice, setNotice] = useState(initial.error ? { severity: "warning", text: initial.error } : null);
    const social=useSocialConnections(tab==="social-accounts");
    const updateConnection=row=>social.setData(previous=>previous?{...previous,items:previous.items.map(item=>item.platformId===row.platformId?row:item)}:previous);
    const [reading, setReading] = useState(false);
    const input = useRef(null);
    const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
    const change = (key, value) => {
        // Previous save messages no longer describe the draft.
        setNotice(null);

        // Update the draft without changing saved settings.
        setDraft(previous => ({
            ...previous,
            [key]: value,
        }));
    };
    // All controls edit a draft; persistence occurs only on explicit save.
    const field = (key, label, options, helperText) => <TextField fullWidth size="small" label={label} value={draft[key]} onChange={e => change(key, e.target.value)} select={Boolean(options)} helperText={helperText} slotProps={{ htmlInput: { maxLength: 300 } }}>{options?.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}</TextField>;
    const toggle = (key, label) => <FormControlLabel control={<Switch checked={draft[key]} onChange={e => change(key, e.target.checked)}/>} label={label}/>;
    function save() {
        try {
            if (JSON.stringify(settings.values) !== JSON.stringify(saved)) throw new Error("Settings changed in another tab. Discard changes to load the latest values before saving.");
            const result = settings.save(draft); setSaved(result); setNotice({ severity: "success", text: "Settings saved on this browser." }); }
        catch (error) { setNotice({ severity: "error", text: error.message || "Unable to save settings." }); }
    }
    // Limit logo size to avoid exhausting browser storage. Decode before accepting.
    async function upload(event) {
        const file = event.target.files?.[0]; event.target.value = "";
        if (!file) return;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1024 * 1024) { setNotice({ severity: "error", text: "Choose a PNG, JPG or WEBP logo up to 1 MiB." }); return; }
        setReading(true);
        try {
            const bitmap = await createImageBitmap(file); bitmap.close();
            const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error("Cannot read logo.")); reader.readAsDataURL(file); });
            change("logo", data); setNotice(null);
        } catch { setNotice({ severity: "error", text: "Unable to decode the selected image." }); }
        finally { setReading(false); }
    }
    return <Stack spacing={1.5} sx={{ minWidth: 0 }}>
        {/* Global Header already provides the page title. */}
        <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center" }}>
            <Chip
                size="small"
                label={dirty ? "Unsaved changes" : localTabs.has(tab) ? "Local settings" : "Administrator"}
                color={dirty ? "warning" : "default"}
            />
        </Box>
        {notice && <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.text}</Alert>}
        <Paper variant="outlined" sx={{ borderRadius: 3, minWidth: 0 }}>
            <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" scrollButtons="auto" aria-label="Settings sections">{tabs.map(([key, name]) => <Tab key={key} value={key} label={name} id={`settings-tab-${key}`} aria-controls="settings-panel"/>)}</Tabs>
        </Paper>
        <Paper variant="outlined" sx={panel} role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${tab}`}>
            <Stack spacing={2}>
            {tab === "branding" && <>
                <Typography variant="h6">Company branding</Typography>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" } }}>
                    <Box component="img" src={draft.logo || branding.logo} alt="Company logo preview" sx={{ width: 100, height: 100, objectFit: "contain", border: "1px solid", borderColor: "divider", borderRadius: 2, bgcolor: "white" }}/>
                    <Box><Typography fontWeight={600}>Company logo</Typography><Typography variant="body2" color="text.secondary">PNG, JPG or WEBP · maximum 1 MiB</Typography>
                        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={upload}/>
                        <Button disabled={reading} onClick={() => input.current?.click()}>Upload logo</Button><Button disabled={reading || !draft.logo} onClick={() => change("logo", "")}>Restore default logo</Button>
                    </Box>
                </Stack>
                <Box sx={fields}>{field("companyName", "Company name")}{field("email", "Email")}{field("website", "Website")}{field("phone", "Mobile")}{field("landline", "Landline")}{field("location", "Office location")}</Box>
                <Divider/><Typography variant="h6">Brand colors</Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3,minmax(0,1fr))" }, gap: 2 }}>
                    {[["primary", "Primary"], ["secondary", "Secondary"], ["background", "Background"]].map(([key, label]) => <Stack key={key} spacing={1}><Box component="input" type="color" aria-label={`${label} color picker`} value={/^#[0-9a-f]{6}$/i.test(draft[key]) ? draft[key] : defaults[key]} onChange={e => change(key, e.target.value)} sx={{ width: "100%", height: 44, cursor: "pointer" }}/>{field(key, `${label} HEX`)}</Stack>)}
                </Box>
                <Box sx={{ bgcolor: /^#[0-9a-f]{6}$/i.test(draft.background) ? draft.background : defaults.background, p: 2, borderRadius: 2, border: "1px solid", borderColor: "divider" }}><Box sx={{ bgcolor: draft.primary, color: draft.secondary, p: 2, borderRadius: 1, overflowWrap: "anywhere" }}><Typography fontWeight={700}>{draft.companyName}</Typography><Typography variant="caption">Brand preview</Typography></Box></Box>
                <Alert severity="info">Company name and logo are used in content previews. Brand color preferences are saved without changing the approved navy-and-gold application theme.</Alert>
            </>}
            {tab === "social-accounts" && <><Typography variant="h6">Social accounts</Typography><Alert severity="info">Public handles remain local planning preferences. Official Meta access tokens are verified by the backend and encrypted in SQL Server. Identity verification alone does not authorize publication. New administrator approvals authorize the reviewed eligible account; Meta must grant publishing permission. Existing unarmed or blocked targets require a separate destination review.</Alert>
                {social.error&&<Alert severity="warning">{social.error}</Alert>}
                {PLATFORMS.map(p=><Paper key={p.id} variant="outlined" sx={{p:1.5,borderRadius:2,minWidth:0}}><Stack spacing={1}><Stack direction="row" sx={{alignItems:"center",gap:1,flexWrap:"wrap"}}><SocialPlatformIcon platform={p.id}/><Typography fontWeight={600}>{p.name} account</Typography>{p.id==="x"&&<Chip size="small" color="warning" label="Paid API disabled"/>}</Stack>
                    {field(p.id,"Public handle or account ID")}
                    <SocialConnectionPanel platform={p.id} row={social.data?.items?.find(x=>x.platformId===p.id)} onUpdate={updateConnection}/>
                </Stack></Paper>)}
            </>}
            {tab === "ai" && <><Typography variant="h6">AI Assistant</Typography><LocalAiSettings/><Box sx={fields}>{field("tone", "Caption tone", ["Professional and engaging", "Friendly", "Luxury", "Informative"])}{field("language", "Caption language", ["English", "Arabic", "Filipino"])}</Box>{toggle("hashtags", "Prefer hashtag generation")}</>}
            {/* Separate server-owned admin tools keep their existing APIs and safeguards. */}
            {tab === "automation" && <Suspense fallback={<Typography>Loading automation…</Typography>}><AutomationPage/></Suspense>}
            {tab === "users" && <><Typography variant="h6">User Management</Typography><UsersPage/></>}
            {tab === "security" && <><Typography variant="h6">Audit Activity</Typography><Typography color="text.secondary" variant="body2">Review staff sign-ins, account changes and publishing activity. Passwords and authentication tokens are not displayed.</Typography><ActivityPage/></>}
            {tab === "general" && <><Typography variant="h6">General preferences</Typography><Box sx={fields}><TextField label="Publishing timezone" value="Asia/Dubai (UTC+04:00)" disabled fullWidth/><TextField label="Application language" value="English" disabled fullWidth/>{field("dateFormat", "Preferred date format", ["DD/MM/YYYY", "YYYY-MM-DD", "MM/DD/YYYY"])}{field("calendarView", "Default calendar view", ["month", "week", "day"])}</Box><Alert severity="info">Calendar view applies on the next Calendar visit. Preferred date format applies to saved schedule dates in Manage Posts. Manual approval is always required.</Alert><Divider/><Typography variant="h6">Automation preferences</Typography><Button onClick={()=>setTab("automation")}>Manage local n8n workflow automation</Button><Button component={RouterLink} to="/publishing-queue">Manage shared publishing queue</Button>{field("analyticsInterval", "Preferred analytics sync interval", ["1 hour","6 hours","24 hours"])}<Alert severity="info">Queue pause and resume are managed by the server on Publishing Queue. Analytics preferences do not enable external syncing or paid API calls.</Alert><Divider/><Typography variant="h6">Notification preferences</Typography>{toggle("approvalAlerts", "Approval notifications")}{toggle("reminders", "Publishing reminders")}{toggle("failureAlerts", "Failed publishing alerts")}<Typography variant="caption" color="text.secondary">These options control local record-based header notifications. External delivery is not connected.</Typography></>}
            </Stack>
        </Paper>
        {(localTabs.has(tab)||dirty) && <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "flex-end" }}>
            <Button disabled={reading} onClick={() => { setDraft({ ...defaults }); setNotice({ severity: "info", text: "Defaults loaded into draft. Save to apply." }); }}>Reset defaults</Button>
            <Button variant="outlined" disabled={(!dirty && JSON.stringify(settings.values) === JSON.stringify(saved)) || reading} onClick={() => { setSaved(settings.values); setDraft(settings.values); setNotice(null); }}>Discard changes</Button>
            <Button variant="contained" disabled={!dirty || reading} onClick={save}>Save changes</Button>
        </Stack>}
    </Stack>;
}

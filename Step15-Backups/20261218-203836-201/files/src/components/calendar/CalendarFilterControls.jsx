/** Step 8.7: activate the three existing toolbar controls in place. */
import { useState } from "react";
import { Box, Button, Popover, TextField, MenuItem, Typography } from "@mui/material";
import { Filter, ChevronDown } from "lucide-react";
import { PLATFORM_IDS } from "../../constants/platforms";
import { CONTENT_TYPE_OPTIONS } from "../../constants/contentTypes";
import { activeFilterCount, DEFAULT_FILTERS } from "../../utils/calendarFilters";

const platforms = PLATFORM_IDS.map(id => ({ id, label: id === "tiktok" ? "TikTok" : id[0].toUpperCase() + id.slice(1) }));
const statuses = [{ id: "draft", label: "Draft" }, { id: "pendingApproval", label: "Pending approval" }, { id: "approved", label: "Approved" }, { id: "rejected", label: "Rejected" }, { id: "scheduled", label: "Scheduled" }, { id: "published", label: "Published" }, { id: "failed", label: "Failed" }];

export default function CalendarFilterControls({ filters, onChange }) {
    const [popup, setPopup] = useState(null);
    const count = activeFilterCount(filters);
    // Keep the page as the single source of truth across calendar views.
    const update = (key, value) => onChange(previous => ({ ...previous, [key]: value }));
    const open = (kind, event) => setPopup({ kind, anchor: event.currentTarget });
    const label = (options, value, fallback) => options.find(item => item.id === value)?.label || fallback;
    const activeStyle = active => active ? { borderColor: "#D4AF37", bgcolor: "#FFFBEB", color: "#172B4D" } : {};
    function field(key, title, options, allLabel) {
        return <TextField select fullWidth size="small" label={title} value={filters[key]} onChange={event => update(key, event.target.value)}>
            <MenuItem value="all">{allLabel}</MenuItem>
            {options.map(item => <MenuItem key={item.id} value={item.id}>{item.label}</MenuItem>)}
        </TextField>;
    }
    return <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        <Button variant="outlined" startIcon={<Filter size={16}/>} sx={activeStyle(count > 0)} onClick={event => open("all", event)} aria-haspopup="dialog" aria-expanded={popup?.kind === "all"}>Filters{count ? ` (${count})` : ""}</Button>
        <Button variant="outlined" endIcon={<ChevronDown size={16}/>} sx={activeStyle(filters.platform !== "all")} onClick={event => open("platform", event)} aria-haspopup="dialog" aria-expanded={popup?.kind === "platform"}>{label(platforms, filters.platform, "All Platforms")}</Button>
        <Button variant="outlined" endIcon={<ChevronDown size={16}/>} sx={activeStyle(filters.contentType !== "all")} onClick={event => open("contentType", event)} aria-haspopup="dialog" aria-expanded={popup?.kind === "contentType"}>{label(CONTENT_TYPE_OPTIONS, filters.contentType, "All Content Types")}</Button>
        {/* Secondary controls live in a popover to preserve the approved toolbar. */}
        <Popover open={Boolean(popup)} anchorEl={popup?.anchor} onClose={() => setPopup(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }} slotProps={{ paper: { role: "dialog", "aria-label": "Calendar filters", sx: { p: 2, width: 320, maxWidth: "calc(100vw - 32px)", borderRadius: "12px" } } }}>
            <Box sx={{ display: "grid", gap: 2 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Calendar filters</Typography>
                {(popup?.kind === "all" || popup?.kind === "platform") && field("platform", "Platform", platforms, "All Platforms")}
                {(popup?.kind === "all" || popup?.kind === "contentType") && field("contentType", "Content type", CONTENT_TYPE_OPTIONS, "All Content Types")}
                {popup?.kind === "all" && <>
                    {field("status", "Approval status", statuses, "All Statuses")}
                    <TextField fullWidth size="small" label="Search title or caption" value={filters.search} onChange={event => update("search", event.target.value)}/>
                </>}
                <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Button disabled={!count} onClick={() => onChange({ ...DEFAULT_FILTERS })}>Reset filters</Button>
                    <Button variant="contained" onClick={() => setPopup(null)}>Done</Button>
                </Box>
            </Box>
        </Popover>
    </Box>;
}

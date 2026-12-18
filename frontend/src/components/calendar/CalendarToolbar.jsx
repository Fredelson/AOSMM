/** Step 8.13: responsive Calendar refinements; existing data workflow retained. */
/** Step 8.7: external toolbar with active view and period navigation. */
import { useState } from "react";
import dayjs from "dayjs";
import { Box, Button, ButtonGroup, Paper, Popover, TextField, MenuItem, Typography } from "@mui/material";
import { ChevronLeft, ChevronRight } from "lucide-react";
import CalendarFilterControls from "./CalendarFilterControls";
export default function CalendarToolbar({ view, onViewChange, periodLabel, onMove, selected, onSelect, onToday, filters, onFiltersChange }) {
    const [anchor, setAnchor] = useState(null);
    const [target, setTarget] = useState(selected);
    const [year, setYear] = useState(dayjs(selected).year());
    const [month, setMonth] = useState(dayjs(selected).month());
    // Open with the current selection; cancel never changes the calendar.
    function openPicker(event) {
        setTarget(selected);
        setYear(dayjs(selected).year());
        setMonth(dayjs(selected).month());
        setAnchor(event.currentTarget);
    }
    const validYear = Number.isInteger(Number(year)) && Number(year) >= 1900 && Number(year) <= 9999;
    function applyDate() {
        if (!validYear) return;
        // Start on day one to avoid overflow, then clamp to the target month.
        const first = dayjs(target).date(1).year(Number(year)).month(month);
        onSelect(first.date(Math.min(dayjs(target).date(), first.daysInMonth())).format("YYYY-MM-DD"));
        setAnchor(null);
    }
    return <Paper variant="outlined" sx={{ p: 1.5, borderRadius: "14px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1.5, minWidth: 0 }}>
        {/* Preserve the approved segmented view selector. */}
        <ButtonGroup sx={{ width: { xs: "100%", sm: "auto" }, "& .MuiButton-root": { flex: 1, minHeight: 40 } }} size="small" aria-label="Calendar view">
            {["month", "week", "day"].map((item) => (
                <Button key={item} variant={view === item ? "contained" : "outlined"}
                    aria-pressed={view === item} onClick={() => onViewChange(item)}
                    sx={view === item ? { background: "linear-gradient(180deg,#D9AA49,#AC781C)", color: "white" } : { color: "text.primary" }}>
                    {item[0].toUpperCase() + item.slice(1)}
                </Button>
            ))}
        </ButtonGroup>
        <Box sx={{ display: "flex", alignItems: "center", border: "1px solid", borderColor: "divider", borderRadius: "10px", width: { xs: "100%", sm: "auto" }, minWidth: 0, "& > button": { minWidth: 40 } }}>
            <Button aria-label={`Previous ${view}`} onClick={() => onMove(-1)}><ChevronLeft size={19}/></Button>
            <Button onClick={openPicker} aria-label="Choose calendar month and year" aria-haspopup="dialog" aria-expanded={Boolean(anchor)} sx={{ fontWeight: 700, minWidth: 0, flex: 1, overflowWrap: "anywhere", px: 1, textAlign: "center", color: "text.primary", textTransform: "none" }}>{periodLabel}</Button>
            <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} transformOrigin={{ vertical: "top", horizontal: "center" }} slotProps={{ paper: { role: "dialog", "aria-label": "Calendar date navigation", sx: { p: 2, width: 300, maxWidth: "calc(100vw - 32px)", borderRadius: "12px" } } }}>
                <Box sx={{ display: "grid", gap: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Go to date</Typography>
                    <TextField select label="Month" value={month} onChange={event => setMonth(Number(event.target.value))} size="small" fullWidth>
                        {Array.from({ length: 12 }, (_, index) => <MenuItem key={index} value={index}>{dayjs("2026-01-01").month(index).format("MMMM")}</MenuItem>)}
                    </TextField>
                    <TextField label="Year" type="number" value={year} onChange={event => setYear(event.target.value)} error={!validYear} helperText={!validYear ? "Enter a year from 1900 to 9999" : undefined} size="small" fullWidth slotProps={{ htmlInput: { min: 1900, max: 9999, step: 1 } }}/>
                    <Button variant="outlined" onClick={() => { onToday(); setAnchor(null); }}>Today (Dubai)</Button>
                    <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                        <Button onClick={() => setAnchor(null)}>Cancel</Button>
                        <Button variant="contained" disabled={!validYear} onClick={applyDate}>Go</Button>
                    </Box>
                </Box>
            </Popover>
            <Button aria-label={`Next ${view}`} onClick={() => onMove(1)}><ChevronRight size={19}/></Button>
        </Box>
        <CalendarFilterControls filters={filters} onChange={onFiltersChange}/>
    </Paper>;
}

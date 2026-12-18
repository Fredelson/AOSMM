/** Step 8.13: responsive Calendar refinements; existing data workflow retained. */
/** Step 8.8: responsive Calendar with shared view and date state matching the approved reference. */
import { useState, useEffect, useMemo } from "react";
import { Box, Alert, Button, LinearProgress } from "@mui/material";
import dayjs from "dayjs";
import { useSearchParams } from "react-router-dom";
import CalendarToolbar from "../../components/calendar/CalendarToolbar";
import CalendarGrid from "../../components/calendar/CalendarGrid";
import CalendarPostDetailsDialog from "../../components/calendar/CalendarPostDetailsDialog";
import CalendarRescheduleDialog from "../../components/calendar/CalendarRescheduleDialog";
import useSettingsStore from "../../stores/useSettingsStore";
import { scheduleInstant } from "../../utils/scheduleUtils";
import CalendarQuickActionDialog from "../../components/calendar/CalendarQuickActionDialog";
import CalendarSidebar from "../../components/calendar/CalendarSidebar";
import usePostStore from "../../stores/usePostStore";
import { calendarEvents } from "../../utils/calendarEvents";
import { DEFAULT_FILTERS, activeFilterCount, filterCalendarPosts } from "../../utils/calendarFilters";
// Dubai calendar date, independent of the computer timezone.
function dubaiToday() {
    return new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export default function CalendarPage() {
    // Initialize the visible month and selected day in Dubai time.
    const [params] = useSearchParams();
    const [selected, setSelected] = useState(() => scheduleInstant(params.get("date") || "", "12:00") === null ? dubaiToday() : params.get("date"));
    const [view, setView] = useState(() => useSettingsStore.getState().values.calendarView);
    // Keep the selected post ID separate from the selected calendar date.
    const [quickAction, setQuickAction] = useState(null);
    const save = usePostStore(state => state.save);
    const [proposal, setProposal] = useState(null);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null);
    const reschedule = usePostStore(state => state.reschedule);
    const [detailId, setDetailId] = useState(null);
    // Reuse the existing repository; never modify saved posts from this page.
    const posts = usePostStore(state => state.posts);
    const storeError = usePostStore(state => state.error);
    const detailPost = posts.find(post => post.id === detailId);
    const load = usePostStore(state => state.load);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        load().then(() => { if (active) setLoading(false); })
            .catch(err => { if (active) { setError(err?.message || "Unable to load saved posts."); setLoading(false); } });
        return () => { active = false; };
    }, [load, attempt]);
    // Filter the existing records before converting them to display events.
    const [filters, setFilters] = useState({ ...DEFAULT_FILTERS });
    const filterCount = activeFilterCount(filters);
    const events = useMemo(() => calendarEvents(filterCalendarPosts(posts, filters)), [posts, filters]);
    // A single date anchors all three views and the sidebar.
    const date = dayjs(selected);
    const month = date.startOf("month");
    const weekStart = date.subtract((date.day() + 6) % 7, "day");
    const weekEnd = weekStart.add(6, "day");
    const periodLabel = view === "month" ? month.format("MMMM YYYY")
        : view === "day" ? date.format("ddd, MMM D, YYYY")
        : `${weekStart.format("MMM D, YYYY")} – ${weekEnd.format("MMM D, YYYY")}`;

    // Match the visible period, including adjacent dates shown in the month grid.
    const monthStart = month.subtract((month.day() + 6) % 7, "day");
    const last = month.endOf("month");
    const monthEnd = last.add((7 - last.day()) % 7, "day");
    const rangeStart = (view === "month" ? monthStart : view === "week" ? weekStart : date).format("YYYY-MM-DD");
    const rangeEnd = (view === "month" ? monthEnd : view === "week" ? weekEnd : date).format("YYYY-MM-DD");
    const visibleCount = events.filter(event => event.start.slice(0, 10) >= rangeStart && event.start.slice(0, 10) <= rangeEnd).length;

    // Navigation advances by the currently selected calendar unit.
    function movePeriod(amount) {
        setSelected(previous => dayjs(previous).add(amount, view).format("YYYY-MM-DD"));
    }
    // FullCalendar supplies Dubai wall-clock coordinates, not real UTC instants.
    function propose(id, date, time) {
        if (saving || proposal) return;
        const post = posts.find(item => item.id === id);
        const instant = scheduleInstant(date, time);
        if (!post || instant === null || instant <= Date.now()) {
            setNotice({ severity: "error", text: "Choose a future Dubai publishing time." }); return;
        }
        if (Date.parse(post.scheduledAt) === instant) return;
        setProposal({ post, date, time });
    }
    async function confirm() {
        if (!proposal || saving) return;
        setSaving(true);
        try {
            await reschedule(proposal.post, proposal.date, proposal.time);
            setSelected(proposal.date);
            setNotice({ severity: "success", text: "Post schedule saved. Non-draft content requires renewed approval." });
            setProposal(null);
        } catch (err) {
            setNotice({ severity: "error", text: err.message || "Unable to reschedule." });
            setProposal(null);
        } finally { setSaving(false); }
    }
    // Duplicate through the existing validated repository, never reuse an ID.
    async function duplicate(post, title, date, time) {
        const instant = scheduleInstant(date, time);
        if (instant === null || instant <= Date.now()) throw new Error("Choose a future Dubai publishing time.");
        await save({ ...post.values, title: title.trim(), scheduleMode: "later", scheduleDate: date, scheduleTime: time }, "pendingApproval");
        setSelected(date);
        setNotice({ severity: "success", text: "Post duplicated and submitted for approval locally." });
        setQuickAction(null);
    }
    return <Box sx={{ display: "grid", gap: 1.5, minWidth: 0 }}>
        {notice && <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.text}</Alert>}
        {loading && <LinearProgress aria-label="Loading saved posts"/>}
        {(error || storeError) && <Alert severity="error" action={<Button onClick={() => { setError(""); setLoading(true); setAttempt(n => n + 1); }}>Retry</Button>}>{error || storeError}</Alert>}
        <CalendarToolbar view={view} onViewChange={setView} periodLabel={periodLabel} onMove={movePeriod} selected={selected} onSelect={setSelected} onToday={() => setSelected(dubaiToday())} filters={filters} onFiltersChange={setFilters}/>
        {!loading && !error && filterCount > 0 && <Alert severity="info" action={<Button onClick={() => setFilters({ ...DEFAULT_FILTERS })}>Reset filters</Button>}>{visibleCount ? `${visibleCount} matching posts in this view.` : "No posts match your filters in this view."}</Alert>}
        {/* Match the reference's roughly 68/32 split, stacking on smaller screens. */}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", xl: "minmax(0,2.15fr) minmax(290px,1fr)" }, gap: 1.5, alignItems: "start" }}>
            <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: { xs: view === "day" ? "none" : "block", md: "none" }, color: "text.secondary", fontSize: 12, mb: 0.75 }}>Swipe the calendar horizontally to see all days.</Box>
            <CalendarGrid view={view} selected={selected} onSelect={setSelected} events={events} onPostClick={setDetailId} onReschedule={propose} busy={saving || Boolean(proposal) || loading || Boolean(error)}/>
            </Box>
            <CalendarSidebar month={month} selected={selected} loading={loading} error={error} events={events} filtered={filterCount > 0} onPostClick={setDetailId} onQuickAction={setQuickAction} busy={loading || Boolean(error) || saving || Boolean(proposal)}/>
        </Box>
        {quickAction && <CalendarQuickActionDialog mode={quickAction} posts={posts} selected={selected} onClose={() => setQuickAction(null)} onDuplicate={duplicate} onReschedule={(id, date, time) => { setQuickAction(null); propose(id, date, time); }}/>}
        <CalendarRescheduleDialog proposal={proposal} saving={saving} onCancel={() => setProposal(null)} onConfirm={confirm}/>
        {/* Read-only details use the original repository record. */}
        <CalendarPostDetailsDialog post={detailPost} open={Boolean(detailPost)} onClose={() => setDetailId(null)}/>
    </Box>;
}

/** Step 8.13: responsive Calendar refinements; existing data workflow retained. */
/** Step 8.12: choose a saved post and a future Dubai schedule. */
import { useState, useRef, useEffect } from "react";
import { Alert, Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, MenuItem, TextField, Typography, useMediaQuery, useTheme } from "@mui/material";
import { dubaiToday, scheduleInstant } from "../../utils/scheduleUtils";

export default function CalendarQuickActionDialog({ mode, posts, selected, onClose, onDuplicate, onReschedule }) {
    const fullScreen = useMediaQuery(useTheme().breakpoints.down("sm"));
    const duplicate = mode === "duplicate";
    // Rescheduling uses the same eligible statuses as drag-and-drop.
    const eligible = posts.filter(p => duplicate ? p.values : ["draft", "pendingApproval", "approved", "scheduled"].includes(p.status) && Number.isFinite(Date.parse(p.scheduledAt)));
    const [id, setId] = useState("");
    const [title, setTitle] = useState("");
    // Refresh the clock while the dialog is open.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);
    const [date, setDate] = useState(() => selected >= dubaiToday() ? selected : dubaiToday());
    const [time, setTime] = useState("10:00");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const lock = useRef(false);
    const post = eligible.find(p => p.id === id);
    const instant = scheduleInstant(date, time);
    const valid = post && instant !== null && instant > now && (duplicate ? title.trim().length > 0 && title.trim().length <= 100 : instant !== Date.parse(post.scheduledAt));
    function choose(value) {
        setId(value); setError("");
        const item = eligible.find(p => p.id === value);
        setTitle((item?.values?.title || "Untitled").slice(0, 93) + " (Copy)");
    }
    async function submit(eventTime) {
        if (!valid || lock.current) return;
        // Recheck against the actual clock before saving.
        if (instant <= eventTime) { setError("Choose a future publishing time."); return; }
        lock.current = true; setBusy(true); setError("");
        try {
            if (duplicate) await onDuplicate(post, title, date, time);
            else await onReschedule(id, date, time);
        } catch (err) { setError(err.message || "Unable to save post."); }
        finally { lock.current = false; setBusy(false); }
    }
    return <Dialog open onClose={busy ? undefined : onClose} fullScreen={fullScreen} fullWidth maxWidth="sm" aria-labelledby="quick-action-title" slotProps={{ paper: { sx: { borderRadius: fullScreen ? 0 : 3 } } }}>
        <DialogTitle id="quick-action-title">{duplicate ? "Duplicate Post" : "Reschedule Post"}</DialogTitle>
        <DialogContent dividers><Box sx={{ display: "grid", gap: 2 }}>
            {!eligible.length && <Alert severity="info">No eligible saved posts available.</Alert>}
            <TextField select label="Saved post" value={id} onChange={e => choose(e.target.value)} disabled={busy || !eligible.length} fullWidth>
                <MenuItem value="">Choose a post</MenuItem>
                {eligible.map(p => <MenuItem key={p.id} value={p.id} sx={{ whiteSpace: "normal" }}>{p.values?.title || "Untitled draft"} · {p.status} · {p.values?.scheduleDate || "No fixed date"}</MenuItem>)}
            </TextField>
            {duplicate && <TextField label="New post title" value={title} onChange={e => setTitle(e.target.value)} disabled={busy} slotProps={{ htmlInput: { maxLength: 100 } }}/>} 
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                <TextField type="date" label="Publishing date" value={date} onChange={e => setDate(e.target.value)} disabled={busy} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: dubaiToday(now) } }}/>
                <TextField type="time" label="Publishing time" value={time} onChange={e => setTime(e.target.value)} disabled={busy} slotProps={{ inputLabel: { shrink: true } }}/>
            </Box>
            <Typography variant="caption">Asia/Dubai (UTC+04:00). Choose a future publishing time.</Typography>
            {post && <Typography variant="body2">{post.values?.media?.length || 0} attachments · {(post.values?.platforms || []).join(", ")}</Typography>}
            <Alert severity="info">{duplicate ? "The original remains unchanged. The copy requires fresh approval and must pass content validation." : "Review the original and new schedule before confirming. Existing approval rules apply."}</Alert>
            {error && <Alert severity="error">{error}</Alert>}
        </Box></DialogContent>
        <DialogActions sx={{ p: 2, flexWrap: "wrap", gap: 1, "& .MuiButton-root": { minHeight: 44 } }}><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="contained" disabled={!valid || busy} onClick={() => submit(Date.now())}>{busy ? "Saving…" : duplicate ? "Duplicate Post" : "Review Reschedule"}</Button></DialogActions>
    </Dialog>;
}

/** Step 8.13: responsive Calendar refinements; existing data workflow retained. */
/** Step 8.9: confirm a proposed schedule before changing persistent data. */
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography, Alert, useMediaQuery, useTheme } from "@mui/material";
import { scheduleInstant } from "../../utils/scheduleUtils";

// Format both absolute timestamps in the same publishing timezone.
const format = value => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", dateStyle: "full", timeStyle: "short", hour12: true }).format(value);
export default function CalendarRescheduleDialog({ proposal, saving, onCancel, onConfirm }) {
    const fullScreen = useMediaQuery(useTheme().breakpoints.down("sm"));
    const reapproval = ["approved", "scheduled"].includes(proposal?.post.status);
    return <Dialog open={Boolean(proposal)} onClose={saving ? undefined : onCancel} fullScreen={fullScreen} fullWidth maxWidth="sm" aria-labelledby="reschedule-title" slotProps={{ paper: { sx: { borderRadius: fullScreen ? 0 : 3 } } }}>
        <DialogTitle id="reschedule-title">Reschedule Post</DialogTitle>
        <DialogContent dividers>
            {proposal && <Box sx={{ display: "grid", gap: 2 }}>
                <Typography fontWeight={700}>{proposal.post.values?.title || "Untitled draft"}</Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                    <Box sx={{ p: 2, bgcolor: "#F5F7FA", borderRadius: 2 }}><Typography variant="caption">Original schedule</Typography><Typography>{format(Date.parse(proposal.post.scheduledAt))}</Typography></Box>
                    <Box sx={{ p: 2, bgcolor: "#FFFBEB", borderRadius: 2 }}><Typography variant="caption">New schedule</Typography><Typography>{format(scheduleInstant(proposal.date, proposal.time))}</Typography></Box>
                </Box>
                <Typography variant="caption">Asia/Dubai (UTC+04:00)</Typography>
                {reapproval && <Alert severity="warning">This post will return to Pending approval.</Alert>}
                <Typography variant="body2">Media, caption and platforms remain unchanged. Manual approval is required before publishing.</Typography>
            </Box>}
        </DialogContent>
        <DialogActions sx={{ p: 2, flexWrap: "wrap", gap: 1, "& .MuiButton-root": { minHeight: 44 } }}><Button disabled={saving} onClick={onCancel}>Cancel</Button><Button variant="contained" disabled={saving} onClick={onConfirm}>{saving ? "Saving…" : "Confirm Reschedule"}</Button></DialogActions>
    </Dialog>;
}

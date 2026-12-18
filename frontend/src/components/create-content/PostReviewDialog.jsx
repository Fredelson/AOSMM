/** Review the exact form snapshot before requesting manual approval. */
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Alert, Box } from "@mui/material";
import { PLATFORM_LABELS } from "../../constants/platforms";
import { platformCaption } from "../../utils/platformUtils";
import { colors } from "../../theme/colors";
export default function PostReviewDialog({ values, busy, onClose, onConfirm }) {
    return <Dialog open={Boolean(values)} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
        <DialogTitle>Review Your Content</DialogTitle>
        <DialogContent dividers>
            {values && <Box sx={{ display: "grid", gap: 1.5, overflowWrap: "anywhere" }}>
                <Typography variant="h6">{values.title}</Typography>
                <Typography>Type: {values.contentType}</Typography>
                <Typography sx={{ whiteSpace: "pre-wrap" }}>{values.caption || "No caption"}</Typography>
                <Typography>Platforms: {values.platforms.map(id=>PLATFORM_LABELS[id]).join(", ")}</Typography>
                {values.campaign && <Typography>Campaign: {values.campaign}</Typography>}
                {values.expiresOn && <Typography>Promotion valid through {values.expiresOn} (Dubai)</Typography>}
                {values.platforms.map(id=><Box key={id}><Typography fontWeight={600}>{PLATFORM_LABELS[id]} caption</Typography><Typography sx={{whiteSpace:"pre-wrap"}}>{platformCaption(values,id)||"No caption"}</Typography></Box>)}
                <Typography>Media: {values.media.length} file(s)</Typography>
                {values.media.map((file, index) => <Typography key={index} variant="body2">{file.name}</Typography>)}
                <Typography>{values.scheduleMode === "later" ? `${values.scheduleDate} ${values.scheduleTime} (Dubai time)` : "Publish after approval"}</Typography>
                <Alert severity="info">Manual approval required. Submission does not publish anything.</Alert>
            </Box>}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap" }}>
            <Button disabled={busy} onClick={onClose}>Cancel</Button>
            <Button disabled={busy} onClick={onConfirm} variant="contained" sx={{ bgcolor: colors.brand.gold, color: colors.brand.navy }}>{busy ? "Saving…" : "Submit for Approval"}</Button>
        </DialogActions>
    </Dialog>;
}

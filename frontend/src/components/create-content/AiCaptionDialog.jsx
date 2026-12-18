/** Step 7.8: local caption assistant, isolated from the form until Apply. */
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Stack, TextField, Typography } from "@mui/material";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import CloseIcon from "@mui/icons-material/Close";
import { colors } from "../../theme/colors";
import { CONTENT_FORM_LIMITS } from "../../constants/contentForm";
import { generateMockCaption } from "../../utils/mockCaptionGenerator";

import useSettingsStore from "../../stores/useSettingsStore";

export default function AiCaptionDialog({ title, currentCaption, onClose, onApply }) {
    const settings = useSettingsStore(s => s.values);
    const [instructions, setInstructions] = useState(title ?? "");
    const [tone, setTone] = useState(() => ({"Professional and engaging":"professional","Friendly":"friendly","Luxury":"luxury","Informative":"informative"})[settings.tone] || "promotional");
    const [length, setLength] = useState("medium");
    const [hashtags, setHashtags] = useState(settings.hashtags);
    const [emojis, setEmojis] = useState(true);
    const [result, setResult] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState(false);
    const [replace, setReplace] = useState(false);
    const timer = useRef(null);
    const variant = useRef(0);
    // Cancel simulated work if the dialog is closed or unmounted.
    useEffect(() => () => clearTimeout(timer.current), []);

    function generate() {
        if (busy) return;
        setError(""); setCopied(false); setReplace(false); setResult("");
        if (!instructions.trim()) { setError("Enter a topic or instructions first."); return; }
        setBusy(true);
        // Simulate asynchronous generation without calling an external service.
        timer.current = setTimeout(() => {
            try {
                const caption = generateMockCaption({ instructions, tone, length, hashtags, emojis, variant: variant.current++, companyName: settings.companyName });
                if (caption.length > CONTENT_FORM_LIMITS.CAPTION_MAX_LENGTH) throw new Error("Generated caption exceeds the application limit.");
                setResult(caption);
            } catch (err) { setError(err.message); }
            finally { setBusy(false); }
        }, 500);
    }

    async function copyCaption() {
        try { await navigator.clipboard.writeText(result); setCopied(true); setError(""); }
        catch { setError("Clipboard unavailable. Select and copy the preview manually."); }
    }

    // Explicit confirmation protects existing manual captions from replacement.
    const needsConfirmation = Boolean(currentCaption && currentCaption !== result);
    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="ai-caption-title">
            <DialogTitle component="div" sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <AutoAwesomeOutlinedIcon sx={{ color: colors.brand.goldDark }} />
                <Box sx={{ flex: 1 }}>
                    <Typography id="ai-caption-title" variant="h6" sx={{ color: colors.brand.navy, fontWeight: 700 }}>AI Caption Assistant</Typography>
                    <Typography variant="body2" color="text.secondary">Create a caption for your content</Typography>
                </Box>
                <IconButton type="button" aria-label="Close assistant" onClick={onClose}><CloseIcon /></IconButton>
            </DialogTitle>
            <DialogContent dividers>
                <Stack spacing={2}>
                    <Alert severity="info">Local English templates only. Instructions are included as text, not interpreted by an AI model. Other languages and Ollama require future integration.</Alert>
                    <TextField label="Topic or instructions" multiline minRows={3} fullWidth value={instructions} onChange={e => setInstructions(e.target.value)} disabled={busy} slotProps={{ htmlInput: { maxLength: 2000 } }} />
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                        <TextField select fullWidth label="Tone of voice" value={tone} onChange={e => setTone(e.target.value)} disabled={busy}>
                            { ["promotional", "professional", "friendly", "engaging", "luxury", "informative"].map(value => <MenuItem key={value} value={value} sx={{ textTransform: "capitalize" }}>{value}</MenuItem>) }
                        </TextField>
                        <TextField select fullWidth label="Caption length" value={length} onChange={e => setLength(e.target.value)} disabled={busy}>
                            { ["short", "medium", "long"].map(value => <MenuItem key={value} value={value} sx={{ textTransform: "capitalize" }}>{value}</MenuItem>) }
                        </TextField>
                    </Stack>
                    <Stack direction={{ xs: "column", sm: "row" }}>
                        <FormControlLabel control={<Checkbox checked={hashtags} onChange={e => setHashtags(e.target.checked)} disabled={busy} />} label="Include hashtags" />
                        <FormControlLabel control={<Checkbox checked={emojis} onChange={e => setEmojis(e.target.checked)} disabled={busy} />} label="Include emojis" />
                    </Stack>
                    <Button type="button" variant="contained" disabled={busy} onClick={generate} startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <AutoAwesomeOutlinedIcon />}>
                        {busy ? "Generating…" : result ? "Regenerate Caption" : "Generate Caption"}
                    </Button>
                    {error && <Alert severity="error">{error}</Alert>}
                    {result && <>
                        <TextField label="Generated Caption" multiline minRows={5} fullWidth value={result} slotProps={{ input: { readOnly: true } }} />
                        <Button type="button" variant="outlined" onClick={copyCaption}>{copied ? "Copied" : "Copy Caption"}</Button>
                        {needsConfirmation && <FormControlLabel control={<Checkbox checked={replace} onChange={e => setReplace(e.target.checked)} />} label="Replace my existing caption" />}
                    </>}
                </Stack>
            </DialogContent>
            <DialogActions sx={{ p: 2, flexWrap: "wrap" }}>
                <Button type="button" onClick={onClose}>Cancel</Button>
                <Button type="button" variant="contained" disabled={busy || !result || (needsConfirmation && !replace)} onClick={() => onApply(result)}>Apply Caption</Button>
            </DialogActions>
        </Dialog>
    );
}

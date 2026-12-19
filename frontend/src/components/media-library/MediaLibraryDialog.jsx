/** Step 7.6: session library with temporary selection and validated import. */
import { useState, useRef } from "react";
import { Alert, Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, Typography, useMediaQuery, useTheme } from "@mui/material";
import { colors } from "../../theme/colors";
import { MEDIA_ACCEPT, getMediaRules } from "../../constants/mediaConfig";
import { CONTENT_TYPES } from "../../constants/contentTypes";
import { getFileKey, getMediaType, validateMediaFile, validateMediaCollection } from "../../utils/mediaUtils";
import useMediaLibraryStore from "../../stores/useMediaLibraryStore";
import MediaLibraryCard from "./MediaLibraryCard";
import MediaLibraryToolbar from "./MediaLibraryToolbar";
import MediaLibraryEmptyState from "./MediaLibraryEmptyState";

export default function MediaLibraryDialog({ files, contentType, onClose, onAdd }) {
    const library = useMediaLibraryStore(state => state.files);
    const records = useMediaLibraryStore(state => state.records);
    const displayName = file => records.find(r => r.id === getFileKey(file))?.displayName || file.name;
    const addFiles = useMediaLibraryStore(state => state.addFiles);
    const status = useMediaLibraryStore(state => state.status);
    const storageError = useMediaLibraryStore(state => state.error);
    const retry = useMediaLibraryStore(state => state.hydrate);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");
    const [keys, setKeys] = useState([]);
    const [errors, setErrors] = useState([]);
    const inputRef = useRef(null);
    const theme = useTheme();
    const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
    const existing = new Set(files.map(getFileKey));
    const remaining = Math.max(0, getMediaRules(contentType).maxFiles - files.length);
    const selected = library.filter(file => keys.includes(getFileKey(file)));
    const visible = library.filter(file => `${displayName(file)} ${file.name}`.toLowerCase().includes(search.trim().toLowerCase()) &&
        (filter === "all" || getMediaType(file) === filter));
    // Import real files, independently of the current post's media restrictions.
    async function importFiles(event) {
        const incoming = Array.from(event.target.files ?? []);
        const messages = [];
        const seen = new Set(library.map(getFileKey));
        const valid = incoming.filter(file => {
            const error = validateMediaFile(file, CONTENT_TYPES.POST);
            const key = getFileKey(file);
            if (error || seen.has(key)) {
                messages.push(`${file.name}: ${error || "Already in library."}`);
                return false;
            }
            seen.add(key);
            return true;
        });
        event.target.value = "";
        try{await addFiles(valid);}catch(e){messages.push(e.message);}
        setErrors(messages);
    }
    // Disable incompatible files and enforce available capacity.
    function reason(file) {
        const key = getFileKey(file);
        if (existing.has(key)) return "Already added to content";
        const error = validateMediaFile(file, contentType);
        if (error) return error;
        if (!keys.includes(key) && selected.length >= remaining) return "Media limit reached";
        return "";
    }
    function toggle(file) {
        const key = getFileKey(file);
        if (reason(file)) return;
        setKeys(previous => previous.includes(key) ? previous.filter(item => item !== key) : [...previous, key]);
    }
    // Validate the entire proposed form collection before committing.
    function confirm() {
        if (!selected.length) return;
        const error = validateMediaCollection([...files, ...selected], contentType);
        if (error) { setErrors([error]); return; }
        onAdd(selected);
    }
    return <Dialog open onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="md" aria-labelledby="media-library-title">
        {/* Step 7.7: explicitly stack the title and subtitle. */}
        <DialogTitle id="media-library-title" component="div" sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5 }}>
            <Typography component="h2" variant="h6" sx={{ color: colors.brand.navy, fontWeight: 700 }}>Media Library</Typography>
            <Typography component="p" variant="body2" color="text.secondary">Select media for your content</Typography>
        </DialogTitle>
        <DialogContent dividers>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 2 }}>
                <Typography variant="caption" color="text.secondary">Shared library · {library.length} files</Typography>
                <Button type="button" variant="outlined" onClick={() => inputRef.current?.click()}>Import Files</Button>
                <input ref={inputRef} type="file" hidden multiple accept={Object.values(MEDIA_ACCEPT).flat().join(",")} onChange={importFiles} />
            </Box>
            {status === "loading" && <Alert severity="info">Loading or saving media…</Alert>}
            {status === "error" && <Alert severity="error" action={<Button onClick={retry}>Retry</Button>}>Storage unavailable: {storageError}. The server did not confirm all uploads.</Alert>}
            <MediaLibraryToolbar search={search} onSearch={setSearch} filter={filter} onFilter={setFilter} />
            {errors.length > 0 && <Alert severity="warning" onClose={() => setErrors([])} sx={{ mb: 2, overflowWrap: "anywhere" }}>
                {errors.map((message, index) => <Typography key={index} variant="body2">{message}</Typography>)}
            </Alert>}
            {visible.length ? <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" }, gap: 1.5 }}>
                {visible.map(file => <MediaLibraryCard key={getFileKey(file)} file={file} displayName={displayName(file)} selected={keys.includes(getFileKey(file))} disabledReason={reason(file)} onSelect={() => toggle(file)} />)}
            </Box> : <MediaLibraryEmptyState empty={!library.length} />}
        </DialogContent>
        <DialogActions sx={{ p: 2, flexWrap: "wrap", gap: 1 }}>
            <Typography role="status" variant="body2" color="text.secondary" sx={{ mr: "auto" }}>{selected.length} selected · {remaining} available slots</Typography>
            <Button type="button" onClick={onClose}>Cancel</Button>
            <Button type="button" variant="contained" disabled={!selected.length} onClick={confirm}>Add Selected ({selected.length})</Button>
        </DialogActions>
    </Dialog>;
}

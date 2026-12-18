/** Complete standalone library. Saved posts retain their original File snapshots. */
import { useState, useRef } from "react";
import { Alert, Box, Button, Paper, Typography, TextField, MenuItem, ButtonGroup, Checkbox, Dialog, DialogTitle, DialogContent, DialogActions, Pagination, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import { PlusCircle } from "lucide-react";
import MediaAssetCard from "../../components/media-library/MediaAssetCard";
import MediaLibraryStats from "../../components/media-library/MediaLibraryStats";
import PrimaryButton from "../../components/common/PrimaryButton";
import useMediaLibraryStore from "../../stores/useMediaLibraryStore";
import useMediaObjectUrl from "../../hooks/useMediaObjectUrl";
import { getFileKey, getMediaType, validateMediaFile, formatFileSize } from "../../utils/mediaUtils";
import { CONTENT_TYPES } from "../../constants/contentTypes";
import { MEDIA_ACCEPT } from "../../constants/mediaConfig";
import { readPosts } from "../../utils/postDatabase";

const label = r => r.displayName || r.name;
const kind = r => getMediaType(r.file instanceof File ? r.file : new File([r.file], r.name, { type: r.type, lastModified: r.lastModified }));
const date = r => new Date(r.uploadedAt).toLocaleDateString("en-GB");
// A preview owns its temporary URL and releases it when closed.
function Preview({ record }) {
    const { url, failed } = useMediaObjectUrl(record.file);
    const [bad, setBad] = useState(false);
    const sx = { width: "100%", maxHeight: "65vh", objectFit: "contain" };
    if (failed || bad) return <Alert severity="warning">Preview unavailable. Download the original file instead.</Alert>;
    if (!url) return <Typography>Loading preview…</Typography>;
    return kind(record) === "video" ? <Box component="video" src={url} controls onError={() => setBad(true)} sx={sx}/> : <Box component="img" src={url} alt={label(record)} onError={() => setBad(true)} sx={sx}/>;
}
function download(record) {
    const url = URL.createObjectURL(record.file);
    const a = document.createElement("a"); a.href = url; a.download = record.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export default function MediaLibraryPage() {
    const [params, setParams] = useSearchParams();
    const mediaId = params.get("mediaId");
    const { records, files, status, error, hydrate, addFiles, editRecords } = useMediaLibraryStore();
    const [search, setSearch] = useState(() => params.get("q") || ""); const [type, setType] = useState("all");
    const [sort, setSort] = useState("newest"); const [view, setView] = useState("grid");
    const [page, setPage] = useState(1); const [size, setSize] = useState(12);
    const [selected, setSelected] = useState([]); const [dialog, setDialog] = useState(null);
    const [name, setName] = useState(""); const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false); const lock = useRef(false); const input = useRef(null);
    const disabled = busy || status !== "ready";
    const visible = records.filter(r => (!mediaId || r.id === mediaId) && (type === "all" || kind(r) === type) && `${label(r)} ${r.name}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b) => sort === "name" ? label(a).localeCompare(label(b)) : sort === "size" ? b.size-a.size : sort === "oldest" ? Date.parse(a.uploadedAt)-Date.parse(b.uploadedAt) : Date.parse(b.uploadedAt)-Date.parse(a.uploadedAt));
    const pages = Math.max(1, Math.ceil(visible.length / size)); const current = Math.min(page,pages);
    const shown = visible.slice((current-1)*size,current*size);
    const chosen = selected.filter(id => records.some(r => r.id === id));
    function toggle(id) { setSelected(old => old.includes(id) ? old.filter(x => x !== id) : [...old,id]); }
    function filter(setter,value) { setter(value); setPage(1); setSelected([]); }
    async function upload(incoming) {
        if (disabled || lock.current) return;
        lock.current = true; setBusy(true); setMessage("");
        try {
            const seen = new Set(files.map(getFileKey)); const issues = []; const accepted = [];
            for (const file of incoming) {
                const issue = validateMediaFile(file, CONTENT_TYPES.POST); const key = getFileKey(file);
                if (issue || seen.has(key)) issues.push(`${file.name}: ${issue || "Already in library"}`);
                else { seen.add(key); accepted.push(file); }
            }
            if (accepted.length) await addFiles(accepted);
            setMessage(issues.join("\n") || (accepted.length ? "Import finished. Check storage status above." : "No files selected."));
        } catch (e) { setMessage(e.message); } finally { lock.current = false; setBusy(false); }
    }
    async function confirm() {
        if (disabled || lock.current) return;
        lock.current = true; setBusy(true); setMessage("");
        try {
            if (dialog.mode === "rename") await editRecords([dialog.record.id], name.trim());
            else {
                // Fail closed if saved posts cannot be read. Metadata identity matches the existing library key.
                const posts = await readPosts();
                const used = new Set(posts.flatMap(p => (p.values?.media || []).map(getFileKey)));
                const safe = dialog.ids.filter(id => !used.has(id));
                if (safe.length) await editRecords(safe);
                setMessage(`${safe.length} removed; ${dialog.ids.length-safe.length} protected by saved posts.`);
                setSelected([]);
            }
            setDialog(null);
        } catch(e) { setMessage(e.message); } finally { lock.current = false; setBusy(false); }
    }
    function actions(r) { return <Box sx={{ display:"flex", flexWrap:"wrap", gap:0.5 }}>
        <Button size="small" onClick={() => setDialog({mode:"preview",record:r})}>Preview</Button>
        <Button size="small" onClick={() => download(r)}>Download</Button>
        <Button size="small" disabled={disabled} onClick={() => {setName(label(r));setDialog({mode:"rename",record:r});}}>Rename</Button>
        <Button size="small" color="error" disabled={disabled} onClick={() => setDialog({mode:"delete",ids:[r.id]})}>Delete</Button>
    </Box>; }
    return <Box sx={{display:"grid",gap:2.5,py:3,minWidth:0}}>
        <Box sx={{display:"flex",justifyContent:"flex-end"}}><PrimaryButton disabled={disabled} startIcon={<PlusCircle size={18}/>} onClick={() => input.current?.click()}>Upload Media</PrimaryButton><input hidden ref={input} type="file" multiple accept={Object.values(MEDIA_ACCEPT).flat().join(",")} onChange={e => {const list=Array.from(e.target.files || []);e.target.value="";upload(list);}}/></Box>
        {status === "error" && <Alert severity="error" action={<Button onClick={hydrate}>Retry</Button>}>{error}</Alert>}
        {status === "loading" && <Alert severity="info">Loading or saving media…</Alert>}
        {message && <Alert severity="info" onClose={() => setMessage("")} sx={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{message}</Alert>}
        <MediaLibraryStats records={records} status={status}/>
        {mediaId && <Alert severity="info" action={<Button onClick={()=>setParams({})}>Show all media</Button>}>Showing the selected media record.</Alert>}
        <Paper variant="outlined" sx={{p:{xs:1.5,sm:2.5},borderRadius:3,minWidth:0}}>
            <Box sx={{display:"flex",flexWrap:"wrap",gap:1.5,mb:2}}>
                <TextField size="small" label="Search media" value={search} onChange={e=>filter(setSearch,e.target.value)} sx={{flex:"1 1 200px"}}/>
                <TextField select size="small" label="Media type" value={type} onChange={e=>filter(setType,e.target.value)} sx={{flex:"1 1 130px"}}>{[["all","All Types"],["image","Images"],["video","Videos"]].map(([v,t])=><MenuItem key={v} value={v}>{t}</MenuItem>)}</TextField>
                <TextField select size="small" label="Sort by" value={sort} onChange={e=>filter(setSort,e.target.value)} sx={{flex:"1 1 130px"}}>{[["newest","Newest First"],["oldest","Oldest First"],["name","Name A–Z"],["size","Largest First"]].map(([v,t])=><MenuItem key={v} value={v}>{t}</MenuItem>)}</TextField>
                <ButtonGroup>{["grid","list"].map(v=><Button key={v} variant={view===v?"contained":"outlined"} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</Button>)}</ButtonGroup>
            </Box>
            <Box onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(Array.from(e.dataTransfer.files));}} sx={{border:"1px dashed #D4AF37",p:2,mb:2,textAlign:"center",borderRadius:2}}>Drop images or videos here · Images up to 10 MB, videos up to 100 MB</Box>
            <Box sx={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:1,mb:2}}><Checkbox checked={shown.length>0 && shown.every(r=>chosen.includes(r.id))} indeterminate={shown.some(r=>chosen.includes(r.id)) && !shown.every(r=>chosen.includes(r.id))} onChange={(_,checked)=>setSelected(old=>checked?[...new Set([...old,...shown.map(r=>r.id)])]:old.filter(id=>!shown.some(r=>r.id===id)))} slotProps={{input:{"aria-label":"Select current page"}}}/><Typography>{chosen.length} selected</Typography><Button disabled={!chosen.length} onClick={()=>setSelected([])}>Clear</Button><Button color="error" disabled={disabled||!chosen.length} onClick={()=>setDialog({mode:"delete",ids:chosen})}>Delete selected</Button></Box>
            {!shown.length ? <Typography sx={{p:4,textAlign:"center"}}>{records.length?"No matching media.":"No saved media. Upload files to get started."}</Typography> : view==="grid" ? <Box sx={{display:"grid",gap:2,gridTemplateColumns:{xs:"1fr",sm:"repeat(2,minmax(0,1fr))",lg:"repeat(3,minmax(0,1fr))",xl:"repeat(4,minmax(0,1fr))"}}}>{shown.map(r=><Paper variant="outlined" key={r.id} sx={{minWidth:0,p:1}}><Checkbox checked={chosen.includes(r.id)} onChange={()=>toggle(r.id)} slotProps={{input:{"aria-label":`Select ${label(r)}`}}}/><MediaAssetCard record={r}/>{actions(r)}</Paper>)}</Box> : <Box sx={{overflowX:"auto"}}><Table size="small"><TableHead><TableRow>{["Select","Name","Type","Size","Uploaded","Actions"].map(t=><TableCell key={t}>{t}</TableCell>)}</TableRow></TableHead><TableBody>{shown.map(r=><TableRow key={r.id}><TableCell><Checkbox checked={chosen.includes(r.id)} onChange={()=>toggle(r.id)} slotProps={{input:{"aria-label":`Select ${label(r)}`}}}/></TableCell><TableCell>{label(r)}</TableCell><TableCell>{kind(r)}</TableCell><TableCell>{formatFileSize(r.size)}</TableCell><TableCell>{date(r)}</TableCell><TableCell>{actions(r)}</TableCell></TableRow>)}</TableBody></Table></Box>}
            <Box sx={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:1,mt:2}}><Typography variant="caption">{visible.length} matching / {records.length} saved</Typography><Pagination count={pages} page={current} onChange={(_,v)=>setPage(v)} size="small"/><TextField select size="small" label="Per page" value={size} onChange={e=>filter(setSize,Number(e.target.value))}>{[12,24,48].map(n=><MenuItem key={n} value={n}>{n}</MenuItem>)}</TextField></Box>
        </Paper>
        {dialog && <Dialog open fullWidth maxWidth={dialog.mode==="preview"?"md":"sm"} onClose={busy?undefined:()=>setDialog(null)}><DialogTitle>{dialog.mode==="preview"?label(dialog.record):dialog.mode==="rename"?"Rename media":"Delete media?"}</DialogTitle><DialogContent dividers>{dialog.mode==="preview"?<><Preview key={dialog.record.id} record={dialog.record}/><Typography>{dialog.record.name} · {formatFileSize(dialog.record.size)} · {date(dialog.record)}</Typography></>:dialog.mode==="rename"?<TextField fullWidth label="Library display name" value={name} onChange={e=>setName(e.target.value)} helperText="Original filename and saved posts remain unchanged."/>:<Alert severity="warning">Remove {dialog.ids.length} selected files from the library? Files referenced by saved posts will be skipped.</Alert>}{message && <Typography sx={{whiteSpace:"pre-wrap"}}>{message}</Typography>}</DialogContent><DialogActions><Button disabled={busy} onClick={()=>setDialog(null)}>Close</Button>{dialog.mode!=="preview"&&<Button variant="contained" disabled={disabled||(dialog.mode==="rename"&&(!name.trim()||name.trim().length>200))} onClick={confirm}>{dialog.mode==="rename"?"Save":"Delete"}</Button>}</DialogActions></Dialog>}
    </Box>;
}

/** Manage saved posts locally using the same repository as Calendar. */
import { isAdmin,useSession } from "../../auth/session";
import { useEffect, useState, useRef } from "react";
import { Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Table, TableBody, TableCell, TableHead, TableRow, TableContainer, TablePagination, TextField, Typography, Tabs, Tab } from "@mui/material";
import { useNavigate, useSearchParams } from "react-router-dom";
import SocialPlatformIcon from "../../components/common/SocialPlatformIcon";
import CalendarPostDetailsDialog from "../../components/calendar/CalendarPostDetailsDialog";
import useMediaObjectUrl from "../../hooks/useMediaObjectUrl";
import usePostStore from "../../stores/usePostStore";
import useSettingsStore from "../../stores/useSettingsStore";
import { platformCaption } from "../../utils/platformUtils";
import { labels, editable } from "../../utils/postWorkflow";
import { CONTENT_TYPE_OPTIONS, getContentTypeLabel } from "../../constants/contentTypes";
import BatchPlanningDialog from "../../components/common/BatchPlanningDialog";
import { PLATFORM_LABELS, PLATFORM_IDS } from "../../constants/platforms";

// Temporary thumbnail URLs are released by the existing media hook.
function Thumbnail({file}) {
    const {url} = useMediaObjectUrl(file);
    return <Box sx={{width:64,height:64,bgcolor:"#F5F7FA",borderRadius:1,overflow:"hidden",display:"grid",placeItems:"center",flexShrink:0}}>{url && file?.type?.startsWith("image/") ? <Box component="img" src={url} alt="Post media" sx={{width:"100%",height:"100%",objectFit:"contain"}}/> : <Typography variant="caption">{file ? "Video" : "Text"}</Typography>}</Box>;
}
// The preferred date format does not change UTC storage or Dubai scheduling.
const dateLabel = (p, format = "DD/MM/YYYY") => {
    const instant = Date.parse(p.scheduledAt);
    if (!Number.isFinite(instant)) return "Not scheduled";
    const shifted = new Date(instant + 14400000).toISOString();
    const [year,month,day] = shifted.slice(0,10).split("-");
    const date = format === "YYYY-MM-DD" ? [year,month,day].join("-") : format === "MM/DD/YYYY" ? [month,day,year].join("/") : [day,month,year].join("/");
    return date + " " + shifted.slice(11,16);
};
export default function ManagePostsPage({ approvalOnly = false }) {
    const admin=isAdmin(useSession(s=>s.user));
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const postId = params.get("postId");
    const campaignFilter=params.get("campaign");
    const [batch,setBatch]=useState(null);
    const dateFormat = useSettingsStore(s => s.values.dateFormat);
    const posts = usePostStore(s=>s.posts), load = usePostStore(s=>s.load), save = usePostStore(s=>s.save), mutate = usePostStore(s=>s.mutate), storeError = usePostStore(s=>s.error);
    const [loading,setLoading]=useState(true), [error,setError]=useState(""), [busy,setBusy]=useState(false), [notice,setNotice]=useState("");
    const [status,setStatus]=useState(() => Object.hasOwn(labels,params.get("status")) ? params.get("status") : postId ? "all" : approvalOnly ? "pendingApproval" : "all"), [search,setSearch]=useState(() => params.get("q") || ""), [platform,setPlatform]=useState("all"), [type,setType]=useState("all"), [date,setDate]=useState(""), [sort,setSort]=useState("new"), [page,setPage]=useState(0), [size,setSize]=useState(10);
    const [history,setHistory]=useState(null);
    const [selected,setSelected]=useState([]), [preview,setPreview]=useState(null), [dialog,setDialog]=useState(null), [form,setForm]=useState({});
    const lock=useRef(false);
    useEffect(()=>{let active=true; load().catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[load]);
    const reviewPosts = posts.filter(p => ["pendingApproval","approved","scheduled","rejected","published"].includes(p.status) || p.approvalHistory?.length);
    const source = approvalOnly ? reviewPosts : posts;
    const matches = (p, id) => id === "all" || p.status === id || (approvalOnly && id === "approved" && ["scheduled","published"].includes(p.status));
    const filtered=source.filter(p=> (!postId || p.id === postId) && (!campaignFilter || p.values?.campaign?.trim()===campaignFilter) && matches(p,status) && (platform==="all"||p.values?.platforms?.includes(platform)) && (type==="all"||p.values?.contentType===type) && (!date||p.values?.scheduleDate===date) && `${p.values?.title||""} ${p.values?.caption||""} ${p.values?.campaign||""} ${Object.values(p.values?.platformCaptions||{}).join(" ")}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>sort==="title"?(a.values?.title||"").localeCompare(b.values?.title||""):sort==="old"?String(a.createdAt).localeCompare(String(b.createdAt)):String(b.createdAt).localeCompare(String(a.createdAt)));
    const currentPage=Math.min(page,Math.max(0,Math.ceil(filtered.length/size)-1));
    const visible=filtered.slice(currentPage*size,(currentPage+1)*size);
    const chosen=posts.filter(p=>selected.includes(p.id));
    const livePreview = posts.find(p => p.id === preview?.id);
    const liveHistory = posts.find(p => p.id === history?.id);
    function filter(set,value){set(value);setPage(0);setSelected([]);}
    function open(action,items){setError("");setDialog({action,items});setForm({...items[0]?.values,rejectionReason:""});}
    async function commit(){
        if(lock.current||!dialog)return;lock.current=true;setBusy(true);setError("");setNotice("");
        try {
            if(dialog.action==="duplicate") {const p=dialog.items[0];await save({...p.values,title:(p.values.title||"Untitled").slice(0,93)+" (Copy)",scheduleMode:"afterApproval",scheduleDate:"",scheduleTime:""},"draft");}
            else await mutate(dialog.items,dialog.action,form);
            setDialog(null);setSelected([]);setNotice("Post changes saved locally.");
        } catch(e){setError(e.issues?.map(i=>i.message).join("; ")||e.message||"Unable to save.");}
        finally{lock.current=false;setBusy(false);}
    }
    const toggle=id=>setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);
    return <Box sx={{display:"grid",gap:3,minWidth:0}}>
        <Box sx={{display:"flex",justifyContent:"flex-end",gap:1}}>{approvalOnly&&<Button onClick={()=>navigate("/database-reviews")}>Database reviews</Button>}<Button variant="contained" onClick={()=>navigate(approvalOnly ? "/manage-posts" : "/create-content")}>{approvalOnly ? "Manage Posts" : "+ Create Post"}</Button></Box>
        {campaignFilter&&<Alert severity="info" action={<Button onClick={()=>setParams({})}>Clear campaign</Button>}>Campaign: {campaignFilter}</Alert>}
        <Alert severity="info">Local workflow only. No posts are sent to social platforms. Administrator approval is required. Existing local approvals are planning records only; no external publishing is enabled.</Alert>
        {(error||storeError)&&!dialog&&<Alert severity="error" action={<Button onClick={()=>load().then(()=>setError("")).catch(e=>setError(e.message))}>Retry</Button>}>{error||storeError}</Alert>}{notice&&<Alert severity="success" onClose={()=>setNotice("")}>{notice}</Alert>}
        <Box sx={{display:"grid",gridTemplateColumns:{xs:"repeat(2,minmax(0,1fr))",md:"repeat(4,minmax(0,1fr))"},gap:2}}>{(approvalOnly ? [["pendingApproval","Pending approval"],["approved","Approved / scheduled"],["rejected","Rejected"],["reviewed","Total reviewed"]] : [["all","Total posts"],...Object.entries(labels)]).map(([id,label])=><Paper key={id} variant="outlined" sx={{p:2,borderRadius:3}}><Typography color="text.secondary" variant="body2">{label}</Typography><Typography variant="h5" fontWeight={700}>{loading?"—":source.filter(p=>id==="reviewed" ? (p.approvalHistory?.some(h=>["approve","reject"].includes(h.action)) || ["approved","scheduled","published","rejected"].includes(p.status)) : matches(p,id)).length}</Typography></Paper>)}</Box>
        <Paper variant="outlined" sx={{p:{xs:1,sm:2},borderRadius:3,minWidth:0}}>
            {postId && <Alert severity="info" action={<Button onClick={()=>setParams({})}>Show all posts</Button>}>Showing the selected saved record.</Alert>}
            <Tabs value={status} onChange={(_,v)=>filter(setStatus,v)} variant="scrollable" scrollButtons="auto"><Tab value="all" label="All posts"/>{Object.entries(labels).filter(([id])=>!approvalOnly || ["pendingApproval","approved","rejected"].includes(id)).map(([id,label])=><Tab key={id} value={id} label={label}/>)}</Tabs>
            <Box sx={{display:"flex",flexWrap:"wrap",gap:1.5,my:2,"& .MuiTextField-root":{flex:"1 1 150px"}}}>
                <TextField size="small" label="Search posts" value={search} onChange={e=>filter(setSearch,e.target.value)}/>
                <TextField select size="small" label="Platform" value={platform} onChange={e=>filter(setPlatform,e.target.value)}><MenuItem value="all">All platforms</MenuItem>{PLATFORM_IDS.map(x=><MenuItem key={x} value={x}>{PLATFORM_LABELS[x]}</MenuItem>)}</TextField>
                <TextField select size="small" label="Content type" value={type} onChange={e=>filter(setType,e.target.value)}><MenuItem value="all">All types</MenuItem>{CONTENT_TYPE_OPTIONS.map(x=><MenuItem key={x.id} value={x.id}>{x.label}</MenuItem>)}</TextField>
                <TextField size="small" type="date" label="Dubai schedule date" slotProps={{inputLabel:{shrink:true}}} value={date} onChange={e=>filter(setDate,e.target.value)}/>
                <TextField select size="small" label="Sort" value={sort} onChange={e=>filter(setSort,e.target.value)}><MenuItem value="new">Newest first</MenuItem><MenuItem value="old">Oldest first</MenuItem><MenuItem value="title">Title A–Z</MenuItem></TextField>
                <Button onClick={()=>{setStatus("all");setSearch("");setPlatform("all");setType("all");setDate("");setSort("new");setPage(0);setSelected([]);if(params.toString())setParams({});}}>Reset</Button>
            </Box>
            <Box sx={{display:"flex",gap:1,flexWrap:"wrap",alignItems:"center",mb:1}}><Typography variant="body2">{chosen.length} selected</Typography>{!approvalOnly&&<Button disabled={!chosen.length||chosen.length>50||!chosen.every(editable)||busy} onClick={()=>setBatch({mode:"bulk",items:chosen})}>Bulk schedule</Button>}<Button disabled={!chosen.length||busy} onClick={()=>setSelected([])}>Clear</Button>{(approvalOnly ? ["approve","reject","submit"] : ["approve","reject","submit","delete"]).filter(a=>admin||!["approve","reject"].includes(a)).map(a=><Button key={a} color={a==="delete"?"error":"primary"} disabled={busy||!chosen.length||!chosen.every(p=>a==="delete"?editable(p):a==="submit"?["draft","rejected","failed"].includes(p.status):p.status==="pendingApproval")} onClick={()=>open(a,chosen)}>{a} selected</Button>)}</Box>
            <TableContainer><Table size="small" sx={{minWidth:850}}><TableHead><TableRow><TableCell><Checkbox slotProps={{input:{"aria-label":"Select visible posts"}}} checked={visible.length>0&&visible.every(p=>selected.includes(p.id))} indeterminate={visible.some(p=>selected.includes(p.id))&&!visible.every(p=>selected.includes(p.id))} onChange={(_,v)=>setSelected(old=>v?[...new Set([...old,...visible.map(p=>p.id)])]:old.filter(id=>!visible.some(p=>p.id===id)))}/></TableCell>{["Post","Platforms","Status","Schedule (Dubai)","Actions"].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{visible.map(p=><TableRow key={p.id} hover><TableCell><Checkbox checked={selected.includes(p.id)} onChange={()=>toggle(p.id)} slotProps={{input:{"aria-label":`Select ${p.values?.title||"post"}`}}}/></TableCell><TableCell><Box sx={{display:"flex",gap:1,alignItems:"center"}}><Thumbnail file={p.values?.media?.[0]}/><Box><Typography fontWeight={600}>{p.values?.title||"Untitled draft"}</Typography><Typography variant="caption">{getContentTypeLabel(p.values?.contentType)}{p.values?.campaign?" · "+p.values.campaign:""}</Typography></Box></Box></TableCell><TableCell><Box sx={{display:"flex",gap:1}}>{[...new Set(p.values?.platforms||[])].map(x=><SocialPlatformIcon key={x} platform={x}/>)}</Box></TableCell><TableCell><Chip size="small" label={labels[p.status]||p.status} color={p.status==="pendingApproval"?"warning":p.status==="approved"||p.status==="scheduled"?"success":"default"}/></TableCell><TableCell>{dateLabel(p,dateFormat)}</TableCell><TableCell><Box sx={{display:"flex",flexWrap:"wrap",gap:0.5}}><Button size="small" onClick={()=>setPreview(p)}>Preview</Button><Button size="small" onClick={()=>setHistory(p)}>History</Button><Button size="small" disabled={busy||!editable(p)} onClick={()=>open("edit",[p])}>Edit / schedule</Button>{!approvalOnly && <><Button size="small" disabled={busy} onClick={()=>open("duplicate",[p])}>Duplicate</Button><Button size="small" disabled={busy} onClick={()=>setBatch({mode:"repeat",items:[p]})}>Repeat</Button></>}{(p.status==="pendingApproval"?["approve","reject"]:["draft","rejected","failed"].includes(p.status)?["submit"]:[]).filter(a=>admin||!["approve","reject"].includes(a)).map(a=><Button key={a} size="small" disabled={busy} onClick={()=>open(a,[p])}>{a}</Button>)}{!approvalOnly && <Button size="small" color="error" disabled={busy||!editable(p)} onClick={()=>open("delete",[p])}>Delete</Button>}</Box></TableCell></TableRow>)}</TableBody></Table></TableContainer>
            {!visible.length&&<Typography sx={{p:4,textAlign:"center"}} color="text.secondary">{loading?"Loading saved posts…":"No matching saved posts."}</Typography>}
            <TablePagination component="div" count={filtered.length} page={currentPage} rowsPerPage={size} rowsPerPageOptions={[5,10,25]} onPageChange={(_,v)=>setPage(v)} onRowsPerPageChange={e=>{setSize(Number(e.target.value));setPage(0);}}/>
        </Paper>
        {batch&&<BatchPlanningDialog mode={batch.mode} items={batch.items} onClose={()=>setBatch(null)} onSaved={message=>{setBatch(null);setSelected([]);setNotice(message);}}/>}
        <Dialog open={Boolean(liveHistory)} onClose={()=>setHistory(null)} fullWidth maxWidth="sm"><DialogTitle>Approval history</DialogTitle><DialogContent dividers><Typography fontWeight={700}>{liveHistory?.values?.title}</Typography>{(liveHistory?.approvalHistory || []).map((h,i)=><Paper key={i} variant="outlined" sx={{p:2,my:1}}><Typography>{h.action}: {labels[h.from]} → {labels[h.to]}</Typography><Typography variant="caption">{dateLabel({scheduledAt:h.at},dateFormat)} (Dubai)</Typography>{h.reason && <Typography sx={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{h.reason}</Typography>}</Paper>)}{!liveHistory?.approvalHistory?.length && <Typography>No recorded decisions. Older posts may predate history tracking.</Typography>}<Alert severity="info">Local history only; no verified reviewer identity.</Alert></DialogContent><DialogActions><Button onClick={()=>setHistory(null)}>Close</Button></DialogActions></Dialog>
        <CalendarPostDetailsDialog post={livePreview} open={Boolean(livePreview)} onClose={()=>setPreview(null)}/>
        <Dialog open={Boolean(dialog)} onClose={busy?undefined:()=>setDialog(null)} fullWidth maxWidth="sm"><DialogTitle sx={{textTransform:"capitalize"}}>{dialog?.action} {dialog?.items.length===1?"post":"posts"}</DialogTitle><DialogContent dividers><Box sx={{display:"grid",gap:2}}>{error&&<Alert severity="error">{error}</Alert>}{dialog?.action==="reject"?<><Typography>Reject {dialog.items.length} post(s). This reason applies to every selected post.</Typography><TextField required multiline minRows={3} label="Rejection reason" value={form.rejectionReason||""} onChange={e=>setForm({...form,rejectionReason:e.target.value})} slotProps={{htmlInput:{maxLength:1000}}}/></>:dialog?.action==="edit"?<><TextField label="Title" value={form.title||""} onChange={e=>setForm({...form,title:e.target.value})}/><TextField multiline minRows={4} label="Caption" value={form.caption||""} onChange={e=>setForm({...form,caption:e.target.value})}/><TextField label="Campaign" value={form.campaign||""} onChange={e=>setForm({...form,campaign:e.target.value})} slotProps={{htmlInput:{maxLength:100}}}/><TextField type="date" label="Promotion expiry (Dubai)" value={form.expiresOn||""} onChange={e=>setForm({...form,expiresOn:e.target.value})} slotProps={{inputLabel:{shrink:true}}}/>{(form.platforms||[]).map(id=><TextField key={id} label={PLATFORM_LABELS[id]+" caption override"} multiline value={form.platformCaptions?.[id]||""} onChange={e=>setForm({...form,platformCaptions:{...form.platformCaptions,[id]:e.target.value}})} helperText="Empty inherits common caption"/>)}
        <TextField select label="Schedule" value={form.scheduleMode||"afterApproval"} onChange={e=>setForm({...form,scheduleMode:e.target.value})}><MenuItem value="afterApproval">After approval</MenuItem><MenuItem value="later">Fixed date and time</MenuItem></TextField>{form.scheduleMode==="later"&&<><TextField type="date" label="Dubai date" slotProps={{inputLabel:{shrink:true}}} value={form.scheduleDate||""} onChange={e=>setForm({...form,scheduleDate:e.target.value})}/><TextField type="time" label="Dubai time" slotProps={{inputLabel:{shrink:true}}} value={form.scheduleTime||""} onChange={e=>setForm({...form,scheduleTime:e.target.value})}/></>}<Alert severity="info">Media and platforms are retained. Non-draft edits require renewed approval.</Alert></>:<Typography>Confirm {dialog?.action} for {dialog?.items.length} saved post(s). {dialog?.action==="delete"?"This permanently removes the post records, not library media.":"No external publishing occurs."}</Typography>}{dialog?.action==="approve"&&dialog.items.map(p=><Paper key={p.id} variant="outlined" sx={{p:1.5,overflowWrap:"anywhere"}}><Typography fontWeight={700}>{p.values?.title}</Typography><Typography variant="body2">{p.values?.scheduleDate||"After approval"} {p.values?.scheduleTime||""} · {p.values?.media?.length||0} media file(s)</Typography>{(p.values?.media||[]).map((f,i)=><Typography key={i} variant="caption" sx={{display:"block"}}>{f.name}</Typography>)}{p.values?.expiresOn&&<Typography variant="body2">Expires: {p.values.expiresOn}</Typography>}{(p.values?.platforms||[]).map(id=><Box key={id} sx={{mt:1}}><Typography variant="subtitle2">{PLATFORM_LABELS[id]}</Typography><Typography variant="body2" sx={{whiteSpace:"pre-wrap"}}>{platformCaption(p.values,id)||"No caption"}</Typography></Box>)}</Paper>)}</Box></DialogContent><DialogActions><Button disabled={busy} onClick={()=>setDialog(null)}>Cancel</Button><Button disabled={busy||(dialog?.action==="reject"&&!form.rejectionReason?.trim())} variant="contained" color={dialog?.action==="delete"?"error":"primary"} onClick={commit}>{busy?"Saving…":"Confirm"}</Button></DialogActions></Dialog>
    </Box>;
}

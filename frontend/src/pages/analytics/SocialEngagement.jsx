/** SQL-backed social analytics. The source selector deliberately prevents
 * mixing administrator-reported and official provider observations. */
import {useEffect,useState,useCallback} from "react";
import {Alert,Box,Button,Chip,Dialog,DialogActions,DialogContent,DialogTitle,MenuItem,Paper,Stack,Tab,Tabs,Table,TableBody,TableCell,TableContainer,TableHead,TableRow,TextField,Typography} from "@mui/material";
import {LineChart,Line,XAxis,YAxis,Tooltip,ResponsiveContainer,BarChart,Bar,CartesianGrid} from "recharts";
import {useNavigate} from "react-router-dom";
import {api,isAdmin,useSession} from "../../auth/session";
import {PLATFORMS,PLATFORM_LABELS} from "../../constants/platforms";
import {day} from "../../utils/analytics";
import SocialPlatformIcon from "../../components/common/SocialPlatformIcon";
const metrics=["likes","reactions","comments","shares","reposts","quotes","views","reach","impressions","saves","clicks"];
const names={likes:"Likes",reactions:"Reactions",comments:"Comments / replies",shares:"Shares",reposts:"Reposts",quotes:"Quotes",views:"Views",reach:"Reach",impressions:"Impressions",saves:"Saves",clicks:"Clicks"};
const display=n=>n===null||n===undefined?"N/A":n.toLocaleString();
const date=ms=>new Intl.DateTimeFormat("en-AE",{timeZone:"Asia/Dubai",dateStyle:"medium",timeStyle:"short"}).format(new Date(ms));
const panel={p:2,borderRadius:3,minWidth:0};
const initialTime=()=>new Date(Date.now()+4*3600000).toISOString().slice(0,16);
function localToUtc(value){return new Date(value+"+04:00").toISOString();}
function formatCount(v){if(v.trim()==="")return null;if(!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))throw Error("Counts must be nonnegative whole numbers.");return Number(v);}
function ManualDialog({kind,onClose,onSaved}){
    const [time,setTime]=useState(initialTime),[target,setTarget]=useState(""),[platform,setPlatform]=useState("facebook"),[account,setAccount]=useState(""),[followers,setFollowers]=useState("");
    const [counts,setCounts]=useState({}),[targets,setTargets]=useState({items:[],nextCursor:null}),[cursor,setCursor]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
    useEffect(()=>{if(kind!=="post")return;let active=true;api("/analytics/targets?limit=50"+(cursor?"&cursor="+encodeURIComponent(cursor):"")).then(r=>{if(active)setTargets(r);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[kind,cursor]);
    async function save(){
        setBusy(true);setError("");
        try{
            const measuredAt=localToUtc(time);
            if(kind==="post"){
                if(!target)throw Error("Select a published target.");
                const values=Object.fromEntries(metrics.map(k=>[k,formatCount(counts[k]??"")]));
                if(!Object.values(values).some(v=>v!==null))throw Error("Enter at least one measured count.");
                await api("/analytics/post",{method:"POST",body:{targetId:target,measuredAt,metrics:values}});
            }else{
                const value=formatCount(followers);if(value===null||!account.trim())throw Error("Enter the exact account and follower count.");
                await api("/analytics/account",{method:"POST",body:{platformId:platform,accountId:account.trim(),measuredAt,followers:value}});
            }
            onSaved();
        }catch(e){setError(e.message);}finally{setBusy(false);}
    }
    return <Dialog open onClose={busy?undefined:onClose} fullWidth maxWidth="sm"><DialogTitle>{kind==="post"?"Record measured post metrics":"Record follower measurement"}</DialogTitle><DialogContent><Stack spacing={2}>
        <Alert severity="info">Enter only counts you actually observed in the platform dashboard. Leave unavailable metrics blank. Manual reports are not provider-verified.</Alert>
        {error&&<Alert severity="error">{error}</Alert>}
        <TextField type="datetime-local" label="Measured date/time (Dubai)" value={time} slotProps={{inputLabel:{shrink:true}}} onChange={e=>setTime(e.target.value)}/>
        {kind==="post"?<>
            <TextField select label="Published destination" value={target} onChange={e=>setTarget(e.target.value)} fullWidth><MenuItem value="">Select destination</MenuItem>{targets.items.map(p=><MenuItem key={p.targetId} value={p.targetId}>{p.title} · {PLATFORM_LABELS[p.platform]} · v{p.revisionNumber} · {p.externalPostId}</MenuItem>)}</TextField>
            <Stack direction="row" spacing={1}><Button disabled={!cursor} onClick={()=>{setTarget("");setCursor(null);}}>First page</Button><Button disabled={!targets.nextCursor} onClick={()=>{setTarget("");setCursor(targets.nextCursor);}}>Next page</Button></Stack>
            {!targets.items.length&&<Typography color="text.secondary">No confirmed or manually recorded publication receipts yet.</Typography>}
            <Box sx={{display:"grid",gridTemplateColumns:{xs:"1fr",sm:"repeat(2,minmax(0,1fr))"},gap:1.5}}>{metrics.map(k=><TextField key={k} size="small" label={names[k]} value={counts[k]??""} onChange={e=>setCounts(v=>({...v,[k]:e.target.value}))} slotProps={{htmlInput:{inputMode:"numeric",maxLength:16}}}/>)}</Box>
        </>:<>
            <TextField select label="Platform" value={platform} onChange={e=>setPlatform(e.target.value)}>{PLATFORMS.map(p=><MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}</TextField>
            <TextField label="Account handle or numeric ID" value={account} onChange={e=>setAccount(e.target.value)} slotProps={{htmlInput:{maxLength:100}}}/>
            <TextField label="Followers" value={followers} onChange={e=>setFollowers(e.target.value)} slotProps={{htmlInput:{inputMode:"numeric",maxLength:16}}}/>
        </>}
    </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy} variant="contained" onClick={save}>Save measurement</Button></DialogActions></Dialog>;
}
export default function SocialEngagement(){
    const user=useSession(s=>s.user),administrator=isAdmin(user),navigate=useNavigate();
    const [source,setSource]=useState("API"),[platform,setPlatform]=useState("all"),[range,setRange]=useState(()=>({from:day(Date.now()-29*86400000),to:day(Date.now())}));
    const [report,setReport]=useState(null),[control,setControl]=useState(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[tab,setTab]=useState(0),[modal,setModal]=useState(null),[history,setHistory]=useState(null);
    const query=new URLSearchParams({source,platform,...range}).toString(),valid=Boolean(range.from&&range.to&&range.from<=range.to);
    const refresh=useCallback(async()=>{try{const [r,c]=await Promise.all([api("/analytics/report?"+query),api("/analytics/control")]);setReport(r);setControl(c);setError("");}catch(e){setError(e.message);setReport(null);}},[query]);
    useEffect(()=>{if(!administrator||!valid)return;let active=true;Promise.all([api("/analytics/report?"+query),api("/analytics/control")]).then(([r,c])=>{if(active){setReport(r);setControl(c);setError("");}}).catch(e=>{if(active){setError(e.message);setReport(null);}});return()=>{active=false;};},[administrator,query,valid]);
    async function operation(path,body){setBusy(true);setError("");setNotice("");try{const r=await api(path,{method:"POST",body});if(path.endsWith("/sync"))setNotice("Read-only synchronization: "+r.saved+" saved, "+r.unavailable+" unavailable, "+r.skipped+" skipped.");await refresh();}catch(e){setError(e.message);}finally{setBusy(false);}}
    async function download(format,table="posts"){setBusy(true);try{const blob=await api("/analytics/export?"+query+"&format="+format+"&table="+table,{responseType:"blob"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="AOSMM-"+source.toLowerCase()+"-"+table+"."+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}catch(e){setError(e.message);}finally{setBusy(false);}}
    const current=report?.source===source&&report?.from===range.from&&report?.to===range.to&&report?.platform===platform?report:null,rows=current?.rows||[],groups=current?.platforms||[],followers=current?.followers||[];
    if(!administrator)return <Alert severity="info">Shared social analytics and provider synchronization require an administrator account. Content and approvals reporting remains available.</Alert>;
    return <Stack spacing={2} sx={{minWidth:0}}>
        <Paper className="analytics-controls" variant="outlined" sx={panel}><Stack spacing={2}>
            <Stack direction="row" sx={{gap:1.5,flexWrap:"wrap",alignItems:"center"}}>
                <TextField select size="small" label="Measurement source" value={source} onChange={e=>setSource(e.target.value)} sx={{minWidth:210}}><MenuItem value="API">Official API snapshots</MenuItem><MenuItem value="MANUAL">Manual observations</MenuItem></TextField>
                <TextField size="small" type="date" label="From (Dubai)" value={range.from} slotProps={{inputLabel:{shrink:true}}} onChange={e=>setRange(r=>({...r,from:e.target.value}))}/>
                <TextField size="small" type="date" label="To (Dubai)" value={range.to} slotProps={{inputLabel:{shrink:true}}} onChange={e=>setRange(r=>({...r,to:e.target.value}))}/>
                <TextField select size="small" label="Platform" value={platform} onChange={e=>setPlatform(e.target.value)} sx={{minWidth:140}}><MenuItem value="all">All platforms</MenuItem>{PLATFORMS.map(p=><MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}</TextField>
                <Button disabled={busy||!valid} onClick={refresh}>Refresh report</Button>
            </Stack>
            <Stack direction="row" sx={{flexWrap:"wrap",gap:1}}>
                <Button variant="contained" onClick={()=>setModal("post")}>Record post metrics</Button><Button variant="outlined" onClick={()=>setModal("account")}>Record followers</Button>
                <Button disabled={!current||busy} onClick={()=>download("csv")}>Latest posts CSV</Button><Button disabled={!current||busy} onClick={()=>download("csv","history")}>History CSV</Button><Button disabled={!current||busy} onClick={()=>download("csv","followers")}>Follower CSV</Button><Button disabled={!current||busy} onClick={()=>download("xlsx")}>Excel report</Button>
            </Stack>
            <Stack direction="row" sx={{flexWrap:"wrap",alignItems:"center",gap:1}}>
                <Chip label={control?.enabled?"Automatic sync enabled":"Automatic sync off"} color={control?.enabled?"success":"default"}/>
                <Button disabled={busy||!control} onClick={()=>operation("/analytics/control",{enabled:!control.enabled,version:control.version})}>{control?.enabled?"Disable automatic sync":"Enable automatic read-only sync"}</Button>
                <Button variant="outlined" disabled={busy||!control} onClick={()=>operation("/analytics/sync",{})}>Sync next batch now</Button>
            </Stack>
            <Typography variant="caption">Synchronization reads authorized Meta analytics only; no external publishing or paid requests. Last sync: {control?.lastRunAt?date(control.lastRunAt):"Never"} · {control?.lastResult||"No result"}</Typography>
        </Stack></Paper>
        {!valid&&<Alert severity="warning">Choose a valid date range.</Alert>}{error&&<Alert severity="error">{error}</Alert>}{notice&&<Alert severity="info">{notice}</Alert>}
        <Alert severity="info">{source==="API"?"Provider responses only. Missing permissions or unreturned metrics stay N/A.":"Administrator-reported observations only, not provider-verified."} Latest cumulative measurement per target in this date range; these are not gains during the period. Sources are never combined.</Alert>
        <Paper variant="outlined" sx={{borderRadius:3,minWidth:0}}><Tabs value={tab} onChange={(_,v)=>setTab(v)} variant="scrollable" scrollButtons="auto"><Tab label="Post performance"/><Tab label="Comments"/><Tab label="Growth & performance"/></Tabs></Paper>
        {tab===0&&<>
            <Box sx={{display:"grid",gridTemplateColumns:{xs:"repeat(2,minmax(0,1fr))",md:"repeat(4,minmax(0,1fr))"},gap:2}}>{["likes","comments","shares","reach","impressions","views","reactions","reposts"].map(k=><Paper key={k} variant="outlined" sx={panel}><Typography color="text.secondary" variant="body2">{names[k]}</Typography><Typography variant="h5" sx={{color:"#0B1D36",fontWeight:700}}>{display(current?.totals[k]?.value)}</Typography><Typography variant="caption">{current?.totals[k]?.available??0} / {rows.length} targets measured</Typography></Paper>)}</Box>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Platform performance</Typography><Typography variant="caption">Complete totals only; summed post reach is not unique audience.</Typography><TableContainer><Table size="small" sx={{minWidth:850}}><TableHead><TableRow>{["Platform","Measured targets",...metrics.map(k=>names[k])].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{groups.filter(g=>platform==="all"||platform===g.platform).map(g=><TableRow key={g.platform}><TableCell><SocialPlatformIcon platform={g.platform}/> {PLATFORM_LABELS[g.platform]}</TableCell><TableCell>{g.count}</TableCell>{metrics.map(k=><TableCell key={k}>{display(g.metrics[k].value)}</TableCell>)}</TableRow>)}</TableBody></Table></TableContainer>
            {groups.some(g=>g.metrics.likes.value!==null)&&<Box sx={{height:220}}><ResponsiveContainer width="100%" height="100%"><BarChart data={groups.filter(g=>g.metrics.likes.value!==null).map(g=>({platform:PLATFORM_LABELS[g.platform],likes:g.metrics.likes.value}))}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="platform"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="likes" fill="#D4AF37"/></BarChart></ResponsiveContainer></Box>}</Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Individual post performance</Typography>{!rows.length?<Alert severity="info" sx={{mt:1}}>{source==="API"?"No verified API snapshots available for these filters.":"No manual observations available for these filters."}</Alert>:<TableContainer><Table size="small" sx={{minWidth:1040}}><TableHead><TableRow>{["Post","Platform","Measured (Dubai)",...metrics.map(k=>names[k]),"Engagement","Rate / reach","History"].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{rows.map(r=><TableRow key={r.targetId}><TableCell><Button onClick={()=>navigate("/manage-posts?postId="+encodeURIComponent(r.postId))}>{r.title}</Button><Typography variant="caption" display="block">Rev {r.revisionNumber} · {r.externalPostId}</Typography></TableCell><TableCell>{PLATFORM_LABELS[r.platform]}</TableCell><TableCell>{date(r.measuredAt)}</TableCell>{metrics.map(k=><TableCell key={k}>{display(r.metrics[k])}</TableCell>)}<TableCell>{display(r.engagement)}</TableCell><TableCell>{r.rate===null?"N/A":r.rate.toFixed(2)+"%"}</TableCell><TableCell><Button onClick={()=>setHistory(r.targetId)}>View history</Button></TableCell></TableRow>)}</TableBody></Table></TableContainer>}</Paper>
        </>}
        {tab===1&&<Paper variant="outlined" sx={panel}><Typography variant="h6">Public comments</Typography><Alert severity="info">No actual comment records are retrieved in Step 23. Comment and reply counts are available in post performance when measured. No comment text, private messages or automatic replies are collected.</Alert></Paper>}
        {tab===2&&<>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Follower growth</Typography><Box sx={{display:"grid",gridTemplateColumns:{xs:"1fr",md:"repeat(2,minmax(0,1fr))"},gap:1}}>{PLATFORMS.filter(p=>platform==="all"||p.id===platform).map(p=><Paper key={p.id} variant="outlined" sx={{p:1.5,minWidth:0}}><SocialPlatformIcon platform={p.id}/><Typography fontWeight={600}>{p.name}</Typography>{followers.some(g=>g.platform===p.id)?followers.filter(g=>g.platform===p.id).map(g=><Box key={g.accountId} sx={{mt:1,minWidth:0}}><Typography variant="caption">{g.accountId}</Typography><Typography>Followers: {display(g.current)} · Growth: {display(g.change)}</Typography>{g.points.length>1&&<Box sx={{height:180}}><ResponsiveContainer width="100%" height="100%"><LineChart data={g.points.map(v=>({date:day(v.measuredAt),followers:v.followers}))}><XAxis dataKey="date" tick={{fontSize:10}}/><YAxis allowDecimals={false}/><Tooltip/><Line type="monotone" dataKey="followers" stroke="#D4AF37"/></LineChart></ResponsiveContainer></Box>}</Box>):<Typography color="text.secondary">Followers: N/A · Growth: N/A</Typography>}</Paper>)}</Box></Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Campaign engagement</Typography>{!current?.campaigns.length?<Typography color="text.secondary">No measured campaign engagement available.</Typography>:<TableContainer><Table size="small"><TableHead><TableRow>{["Campaign","Platform","Targets","Likes","Comments","Shares","Reach"].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{current.campaigns.map(c=><TableRow key={c.campaign+":"+c.platform}><TableCell>{c.campaign}</TableCell><TableCell>{PLATFORM_LABELS[c.platform]}</TableCell><TableCell>{c.count}</TableCell>{["likes","comments","shares","reach"].map(k=><TableCell key={k}>{display(c.metrics[k].value)}</TableCell>)}</TableRow>)}</TableBody></Table></TableContainer>}</Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Top-performing content</Typography><Typography variant="caption">Only within each platform by likes + comments + shares / reach, when all four inputs are known.</Typography>{PLATFORMS.filter(p=>platform==="all"||p.id===platform).map(p=><Box key={p.id} sx={{mt:1}}><Typography fontWeight={600}>{p.name}</Typography>{rows.filter(r=>r.platform===p.id&&r.rate!==null).sort((a,b)=>b.rate-a.rate).slice(0,5).map(r=><Typography key={r.targetId}>{r.title}: {r.rate.toFixed(2)}%</Typography>)}{!rows.some(r=>r.platform===p.id&&r.rate!==null)&&<Typography color="text.secondary">Not enough comparable measurements.</Typography>}</Box>)}</Paper>
        </>}
        {modal&&<ManualDialog kind={modal} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);setSource("MANUAL");setNotice("Manual observation saved.");if(source==="MANUAL")void refresh();}}/>}
        {history&&<Dialog open onClose={()=>setHistory(null)} fullWidth maxWidth="md"><DialogTitle>Historical post measurements</DialogTitle><DialogContent><TableContainer><Table size="small"><TableHead><TableRow>{["Measured (Dubai)",...metrics.map(k=>names[k])].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{current?.history.filter(r=>r.targetId===history).map(r=><TableRow key={r.id}><TableCell>{date(r.measuredAt)}</TableCell>{metrics.map(k=><TableCell key={k}>{display(r.metrics[k])}</TableCell>)}</TableRow>)}</TableBody></Table></TableContainer></DialogContent><DialogActions><Button onClick={()=>setHistory(null)}>Close</Button></DialogActions></Dialog>}
    </Stack>;
}

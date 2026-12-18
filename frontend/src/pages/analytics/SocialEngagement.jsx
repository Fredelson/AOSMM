/** Engagement and public comments view using the normalized read-only contract.
 * A local refresh rereads records. It does not trigger a network sync. */
import { useState,useEffect } from "react";
import { Alert,Box,Button,Chip,MenuItem,Paper,Stack,Tab,Tabs,Table,TableCell,TableBody,TableContainer,TableHead,TableRow,TextField,Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { PLATFORMS,PLATFORM_LABELS } from "../../constants/platforms";
import { LineChart,Line,XAxis,YAxis,Tooltip,ResponsiveContainer } from "recharts";
import { socialRows,totalMetric,metricKeys,readAccountInsights,followerHistories,postingTimes,ACCOUNT_INSIGHTS_KEY } from "../../utils/socialInsights";
import { csv,day } from "../../utils/analytics";
import usePostStore from "../../stores/usePostStore";
import useSettingsStore from "../../stores/useSettingsStore";
import SocialPlatformIcon from "../../components/common/SocialPlatformIcon";
const display=value=>value===null||value===undefined?"N/A":value.toLocaleString();
const labels={likes:"Likes / reactions",comments:"Comments",shares:"Shares / reposts",views:"Views",reach:"Reach",impressions:"Impressions",saves:"Saves",clicks:"Clicks"};
const panel={p:2,borderRadius:3,minWidth:0};
function exportRows(rows){
    const data=[["Post","Platform","Campaign","External post ID","Measured UTC",...metricKeys,"Engagement rate (reach %)"],...rows.map(r=>[r.title,PLATFORM_LABELS[r.platform],r.campaign,r.externalPostId,r.measuredAt,...metricKeys.map(k=>display(r.metrics[k])),r.rate===null?"N/A":r.rate.toFixed(2)])];
    const url=URL.createObjectURL(new Blob([csv(data)],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="AOSMM-social-engagement.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function SocialEngagement(){
    const posts=usePostStore(s=>s.posts),load=usePostStore(s=>s.load),storeError=usePostStore(s=>s.error);
    const settings=useSettingsStore(s=>s.values),navigate=useNavigate();
    const [tab,setTab]=useState(0),[platform,setPlatform]=useState("all"),[postId,setPostId]=useState(""),[search,setSearch]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
    const [accounts,setAccounts]=useState(readAccountInsights);
    useEffect(()=>{const refresh=e=>{if(e.key===ACCOUNT_INSIGHTS_KEY||e.key===null)setAccounts(readAccountInsights());};window.addEventListener("storage",refresh);return()=>window.removeEventListener("storage",refresh);},[]);
    const valid=!from||!to||from<=to,rows=valid?socialRows(posts,{platform,from,to,postId}):[];
    const selectedPlatforms=platform==="all"?PLATFORMS:PLATFORMS.filter(p=>p.id===platform);
    const published=posts.filter(p=>p.status==="published");
    const comments=rows.flatMap(row=>row.comments.map(c=>({...c,row}))).filter(c=>(c.text+" "+c.username+" "+c.row.title).toLowerCase().includes(search.toLowerCase()));
    const histories=valid?followerHistories(accounts,{platform,from,to}):[];
    const ranking=rows.filter(r=>r.rate!==null).sort((a,b)=>b.rate-a.rate);
    async function refresh(){
        setBusy(true);try{await load();setAccounts(readAccountInsights());setError("");}catch(e){setError(e.message);}finally{setBusy(false);}
    }
    return <Stack spacing={2} sx={{minWidth:0}}>
        <Alert severity="info">Online sync is not connected. Real API snapshots, public comments and account insights will appear only when available. X paid API usage is disabled. No simulated metrics.</Alert>
        <Paper variant="outlined" sx={panel} className="analytics-controls">
            <Tabs value={tab} onChange={(_,v)=>setTab(v)} variant="scrollable" scrollButtons="auto"><Tab label="Engagement"/><Tab label="Comments"/><Tab label="Growth & performance"/></Tabs>
            <Box sx={{display:"flex",flexWrap:"wrap",gap:1.5,mt:2}}>
                <TextField select size="small" label="Social platform" value={platform} onChange={e=>setPlatform(e.target.value)} sx={{minWidth:160}}><MenuItem value="all">All platforms</MenuItem>{PLATFORMS.map(p=><MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}</TextField>
                <TextField select size="small" label="Published record" value={postId} onChange={e=>setPostId(e.target.value)} sx={{minWidth:160,maxWidth:300}}><MenuItem value="">All published records</MenuItem>{published.map(p=><MenuItem key={p.id} value={p.id}>{p.values?.title}</MenuItem>)}</TextField>
                <TextField size="small" type="date" label="Measured from (Dubai)" value={from} onChange={e=>setFrom(e.target.value)} slotProps={{inputLabel:{shrink:true}}}/>
                <TextField size="small" type="date" label="Measured to (Dubai)" value={to} onChange={e=>setTo(e.target.value)} slotProps={{inputLabel:{shrink:true}}}/>
                <Button onClick={refresh} disabled={busy}>Refresh local records</Button><Button disabled title="Requires backend connection">Sync now</Button><Button onClick={()=>navigate("/settings?tab=social-accounts")}>Accounts</Button><Button disabled={!rows.length||!valid} variant="outlined" onClick={()=>exportRows(rows)}>Engagement CSV</Button><Button onClick={()=>window.print()}>Print / PDF</Button>
            </Box><Typography variant="caption" color="text.secondary">Preferred sync interval: {settings.analyticsInterval}. Last saved snapshot: {rows.length?rows[0].measuredAt:"N/A"}. Dates filter snapshot measurements, not inferred posting dates.</Typography>
        </Paper>
        {(!valid||error||storeError)&&<Alert severity="error">{!valid?"Start date must not follow end date.":error||storeError}</Alert>}
        {tab===0&&<>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Performance by platform</Typography><Typography variant="caption">Latest saved snapshot per placement within date filter. N/A is not zero; totals require all included snapshots to supply the metric.</Typography><TableContainer><Table size="small" sx={{minWidth:820}}><TableHead><TableRow>{["Platform","Placements with data",...metricKeys.map(k=>labels[k])].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{selectedPlatforms.map(p=>{const r=rows.filter(x=>x.platform===p.id);return <TableRow key={p.id}><TableCell><Box sx={{display:"flex",gap:1,alignItems:"center"}}><SocialPlatformIcon platform={p.id}/>{p.name}</Box></TableCell><TableCell>{r.length}</TableCell>{metricKeys.map(k=><TableCell key={k}>{display(totalMetric(r,k))}</TableCell>)}</TableRow>;})}</TableBody></Table></TableContainer></Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Individual post performance</Typography>{!rows.length?<Alert severity="info" sx={{mt:2}}>No verified API snapshots available for these filters.</Alert>:<TableContainer><Table size="small" sx={{minWidth:850}}><TableHead><TableRow>{["Post","Platform","Measured UTC",...metricKeys.map(k=>labels[k]),"Engagement / reach","Source"].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{rows.map(r=><TableRow key={r.key}><TableCell><Button onClick={()=>navigate("/manage-posts?postId="+encodeURIComponent(r.postId))}>{r.title}</Button></TableCell><TableCell>{PLATFORM_LABELS[r.platform]}</TableCell><TableCell>{r.measuredAt}</TableCell>{metricKeys.map(k=><TableCell key={k}>{display(r.metrics[k])}</TableCell>)}<TableCell>{r.rate===null?"N/A":r.rate.toFixed(2)+"%"}</TableCell><TableCell>{r.url?<Button href={r.url} target="_blank" rel="noopener noreferrer">Open post</Button>:"N/A"}</TableCell></TableRow>)}</TableBody></Table></TableContainer>}</Paper>
        </>}
        {tab===1&&<Paper variant="outlined" sx={panel}><Typography variant="h6">Public comments</Typography><TextField fullWidth size="small" label="Search comments, users and posts" value={search} onChange={e=>setSearch(e.target.value)} sx={{my:2}}/>{comments.length?comments.map(c=><Box key={c.row.key+":"+c.id} sx={{p:2,border:1,borderColor:"divider",mb:1,borderRadius:2,overflowWrap:"anywhere"}}><Box sx={{display:"flex",gap:1,alignItems:"center",flexWrap:"wrap"}}><SocialPlatformIcon platform={c.row.platform}/><Typography fontWeight={600}>{c.username}</Typography><Chip size="small" label={day(c.createdAt)}/></Box><Typography variant="caption">{c.row.title}</Typography><Typography sx={{whiteSpace:"pre-wrap",my:1}}>{c.text}</Typography><Typography variant="caption">Likes: {display(c.likes)}</Typography>{c.row.url&&<Button href={c.row.url} target="_blank" rel="noopener noreferrer">Open original post</Button>}</Box>):<Alert severity="info">No actual comment records available. Comment counts do not imply access to comment text; permissions vary by platform.</Alert>}<Typography variant="caption">Read-only. No private messages, automatic replies or moderation.</Typography></Paper>}
        {tab===2&&<>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Follower growth</Typography>
            {!histories.length&&<Alert severity="info" sx={{my:1}}>Account-level follower history is not connected. No inferred growth.</Alert>}
            <Box sx={{display:"grid",gridTemplateColumns:{xs:"1fr",md:"repeat(2,minmax(0,1fr))"},gap:1}}>
            {selectedPlatforms.map(p=>{const groups=histories.filter(h=>h.platform===p.id);return <Paper key={p.id} variant="outlined" sx={{p:1.5,minWidth:0}}><SocialPlatformIcon platform={p.id}/><Typography fontWeight={600}>{p.name}</Typography>{groups.length?groups.map(g=><Box key={g.key} sx={{mt:1}}><Typography variant="caption">{g.account}</Typography><Typography>Followers: {display(g.current)} · Growth: {g.change===null?"N/A":g.change.toLocaleString()}</Typography>{g.points.length>1&&<Box sx={{height:180}}><ResponsiveContainer width="100%" height="100%"><LineChart data={g.points}><XAxis dataKey="date" tick={{fontSize:10}}/><YAxis allowDecimals={false}/><Tooltip/><Line type="monotone" dataKey="followers" stroke="#B98A2D"/></LineChart></ResponsiveContainer></Box>}</Box>):<><Typography color="text.secondary">Followers: N/A</Typography><Typography color="text.secondary">Growth: N/A</Typography></>}</Paper>;})}</Box></Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Observed posting times (Dubai)</Typography><Typography variant="caption">Requires at least three comparable posts in the same platform and hour. Uses recorded publishing times and engagement / reach; descriptive, not a guarantee.</Typography>{selectedPlatforms.map(p=>{const times=postingTimes(rows,p.id);return <Box key={p.id} sx={{mt:1}}><Typography fontWeight={600}>{p.name}</Typography>{times.length?times.slice(0,3).map(t=><Typography key={t.hour} variant="body2">{t.hour}:00 · average {t.average.toFixed(2)}% ({t.count} posts)</Typography>):<Typography color="text.secondary">Not enough comparable data.</Typography>}</Box>;})}</Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Campaign engagement</Typography>{rows.some(r=>r.campaign)?<TableContainer><Table size="small"><TableHead><TableRow>{["Campaign","Platform","Snapshots","Likes","Comments","Shares"].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{[...new Set(rows.map(r=>r.campaign).filter(Boolean))].flatMap(c=>selectedPlatforms.map(p=>{const items=rows.filter(r=>r.campaign===c&&r.platform===p.id);return items.length?<TableRow key={c+":"+p.id}><TableCell>{c}</TableCell><TableCell>{p.name}</TableCell><TableCell>{items.length}</TableCell>{["likes","comments","shares"].map(k=><TableCell key={k}>{display(totalMetric(items,k))}</TableCell>)}</TableRow>:null;}))}</TableBody></Table></TableContainer>:<Typography color="text.secondary">No measured campaign engagement available.</Typography>}</Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Top-performing content</Typography><Typography variant="caption">Ranked only within a platform by (likes + comments + shares) / reach. No cross-platform ranking.</Typography>{selectedPlatforms.map(p=><Box key={p.id} sx={{mt:2}}><Typography fontWeight={600}>{p.name}</Typography>{ranking.filter(r=>r.platform===p.id).length?ranking.filter(r=>r.platform===p.id).slice(0,5).map(r=><Typography key={r.key} variant="body2">{r.title}: {r.rate.toFixed(2)}%</Typography>):<Typography color="text.secondary" variant="body2">Performance rankings are unavailable until comparable real data is connected.</Typography>}</Box>)}</Paper>
        </>}
    </Stack>;
}

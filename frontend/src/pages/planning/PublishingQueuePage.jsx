/** Local queue projection: no jobs are executed without a future backend. */
import { useState,useEffect } from "react";
import { Alert,Box,Button,Chip,MenuItem,Paper,Stack,Table,TableBody,TableCell,TableContainer,TableHead,TableRow,TextField,Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import usePostStore from "../../stores/usePostStore";
import useSettingsStore from "../../stores/useSettingsStore";
import { labels } from "../../utils/postWorkflow";
import { queueState } from "../../utils/planning";
import SocialPlatformIcon from "../../components/common/SocialPlatformIcon";
export default function PublishingQueuePage(){
    const posts=usePostStore(s=>s.posts),load=usePostStore(s=>s.load),storeError=usePostStore(s=>s.error);
    const settings=useSettingsStore(s=>s.values),save=useSettingsStore(s=>s.save);
    const [filter,setFilter]=useState("all"),[error,setError]=useState(""),[now,setNow]=useState(Date.now),[busy,setBusy]=useState(false);
    const navigate=useNavigate();
    useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(id);},[]);
    const scope=posts.filter(p=>p.status!=="draft");
    const visible=scope.filter(p=>filter==="all"||p.status===filter).sort((a,b)=>String(a.scheduledAt||"").localeCompare(String(b.scheduledAt||"")));
    async function refresh(){setBusy(true);try{await load();setNow(Date.now());setError("");}catch(e){setError(e.message);}finally{setBusy(false);}}
    function pause(){try{save({...useSettingsStore.getState().values,publishingPaused:!settings.publishingPaused});setError("");}catch(e){setError(e.message);}}
    return <Stack spacing={2} sx={{minWidth:0}}>
        <Alert severity={settings.publishingPaused?"warning":"info"}>No external publishing worker is connected. {settings.publishingPaused?"Future publishing pause preference is enabled.":"Publishing still requires administrator approval and a connected worker."}</Alert>
        {(error||storeError)&&<Alert severity="error">{error||storeError}</Alert>}
        <Paper variant="outlined" sx={{p:2,borderRadius:3,display:"flex",flexWrap:"wrap",alignItems:"center",gap:1}}>
            <Chip label={settings.publishingPaused?"Paused preference":"Not connected"} color={settings.publishingPaused?"warning":"default"}/><Button variant="contained" onClick={pause}>{settings.publishingPaused?"Resume preference":"Pause future publishing"}</Button>
            <Button onClick={refresh} disabled={busy}>Refresh queue</Button>
            <TextField size="small" select label="Status" value={filter} onChange={e=>setFilter(e.target.value)} sx={{minWidth:150}}><MenuItem value="all">All queue records</MenuItem>{Object.entries(labels).filter(([id])=>id!=="draft").map(([id,label])=><MenuItem key={id} value={id}>{label}</MenuItem>)}</TextField>
        </Paper>
        <Box sx={{display:"grid",gap:2,gridTemplateColumns:{xs:"repeat(2,minmax(0,1fr))",md:"repeat(4,minmax(0,1fr))"}}}>{[["pendingApproval","Awaiting approval"],["approved","Approved"],["scheduled","Scheduled"],["failed","Saved failures"]].map(([id,label])=><Paper key={id} variant="outlined" sx={{p:2,borderRadius:3}}><Typography variant="body2" color="text.secondary">{label}</Typography><Typography variant="h4">{scope.filter(p=>p.status===id).length}</Typography></Paper>)}</Box>
        <Paper variant="outlined" sx={{borderRadius:3,minWidth:0}}><TableContainer><Table size="small" sx={{minWidth:700}}><TableHead><TableRow>{["Post","Platforms","Review status","Dubai schedule","Readiness","Action"].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{visible.map(p=><TableRow key={p.id}><TableCell>{p.values?.title}</TableCell><TableCell><Box sx={{display:"flex",gap:.5}}>{(p.values?.platforms||[]).map(id=><SocialPlatformIcon key={id} platform={id}/>)}</Box></TableCell><TableCell>{labels[p.status]||p.status}</TableCell><TableCell>{p.values?.scheduleDate?p.values.scheduleDate+" "+p.values.scheduleTime:"After approval"}</TableCell><TableCell>{queueState(p,settings.publishingPaused,now)}</TableCell><TableCell><Button onClick={()=>navigate((p.status==="pendingApproval"?"/approval-center":"/manage-posts")+"?postId="+encodeURIComponent(p.id))}>{p.status==="failed"?"Review / resubmit":"Open record"}</Button></TableCell></TableRow>)}</TableBody></Table></TableContainer>{!visible.length&&<Typography sx={{p:3,textAlign:"center"}} color="text.secondary">No matching queue records.</Typography>}</Paper>
    </Stack>;
}

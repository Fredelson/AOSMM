/** Server-owned approval-bound queue. No browser-only pause or simulated publishing. */
import {useCallback,useEffect,useRef,useState} from "react";
import {Alert,Box,Button,Chip,MenuItem,Paper,Stack,Table,TableBody,TableCell,TableContainer,TableHead,TableRow,TextField,Typography} from "@mui/material";
import {useNavigate} from "react-router-dom";
import {api} from "../../auth/session";
import ExecutionDialog from "../../components/publishing/ExecutionDialog";
import SocialPlatformIcon from "../../components/common/SocialPlatformIcon";
const labels={WAITING:"Waiting for schedule",DUE:"Due · authorization required",PAUSED:"Paused",MANUAL_REQUIRED:"Manual publishing required",EXPIRED:"Promotion expired",INVALIDATED:"Revision invalidated"};
const date=value=>value?new Intl.DateTimeFormat("en-AE",{timeZone:"Asia/Dubai",dateStyle:"medium",timeStyle:"short"}).format(new Date(value)):"—";
export default function PublishingQueuePage(){
    const [data,setData]=useState(null),[cursor,setCursor]=useState(null),[filter,setFilter]=useState("all"),[error,setError]=useState(""),[busy,setBusy]=useState(false);
    const [execution,setExecution]=useState(null);
    const generation=useRef(0),navigate=useNavigate();
    const load=useCallback(async function loadPage(){
        const request=++generation.current;
        try{
            const result=await api("/queue?limit=50"+(cursor?"&cursor="+encodeURIComponent(cursor):""));
            if(request===generation.current){setData(result);setError("");}
        }catch(e){if(request===generation.current)setError(e.message);}
    },[cursor]);
    const cancel=useCallback(()=>{generation.current++;},[]);
    useEffect(()=>{
        const initial=setTimeout(load,0),timer=setInterval(load,10000);
        return()=>{cancel();clearTimeout(initial);clearInterval(timer);};
    },[load,cancel]);
    async function action(path,body){
        setBusy(true);generation.current++;
        try{await api(path,{method:"POST",body});await load();}
        catch(e){await load();setError(e.message);}
        finally{setBusy(false);}
    }
    const control=data?.control,visible=(data?.items||[]).filter(item=>filter==="all"||item.state===filter);
    return <Stack spacing={2} sx={{minWidth:0}}>
        <Alert severity={control?.paused?"warning":"info"}>Administrator approval is mandatory. Each eligible target needs explicit external publication authorization. Unsupported content is prepared for manual publishing.</Alert>
        {error&&<Alert severity="error">{error}</Alert>}
        <Paper variant="outlined" sx={{p:2,borderRadius:3}}>
            <Stack direction="row" sx={{gap:1,flexWrap:"wrap",alignItems:"center"}}>
                <Chip label={!control?"Checking queue":control.paused?"Queue paused":"Queue active"} color={control?.paused?"warning":"default"}/>
                <Button variant="contained" disabled={!control||busy} onClick={()=>action("/queue/control",{paused:!control.paused,version:control.version})}>{control?.paused?"Resume queue":"Pause queue"}</Button>
                <Button disabled={busy} onClick={load}>Refresh queue</Button>
                <Button disabled={!control||busy} onClick={()=>action("/queue/reconcile",{})}>Scan next batch</Button>
                <Button onClick={()=>navigate("/approval-center")}>Approval Center</Button>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{mt:1}}>Last server scan (Dubai): {date(control?.lastTickAt)}{control?.scanInProgress?" · scan in progress":""}</Typography>
        </Paper>
        <Box sx={{display:"grid",gap:2,gridTemplateColumns:{xs:"repeat(2,minmax(0,1fr))",md:"repeat(4,minmax(0,1fr))"}}}>
            {[["WAITING","Waiting"],["DUE","Due"],["MANUAL_REQUIRED","Manual"],["PAUSED","Paused"]].map(([id,label])=><Paper key={id} variant="outlined" sx={{p:2,borderRadius:3}}><Typography variant="body2" color="text.secondary">{label} · this page</Typography><Typography variant="h4">{data?data.items.filter(p=>p.state===id).length:"—"}</Typography></Paper>)}
        </Box>
        <Paper variant="outlined" sx={{borderRadius:3,minWidth:0}}>
            <Stack direction="row" sx={{p:2,gap:1,flexWrap:"wrap",alignItems:"center"}}>
                <TextField size="small" select label="Status on this page" value={filter} onChange={e=>setFilter(e.target.value)} sx={{minWidth:{xs:0,sm:205},width:{xs:"100%",sm:"auto"}}}><MenuItem value="all">All queue records</MenuItem>{Object.entries(labels).map(([id,label])=><MenuItem key={id} value={id}>{label}</MenuItem>)}</TextField>
                <Button disabled={!cursor||busy} onClick={()=>setCursor(null)}>First page</Button>
                <Button disabled={!data?.nextCursor||busy} onClick={()=>setCursor(data.nextCursor)}>Next page</Button>
            </Stack>
            <TableContainer><Table size="small" sx={{minWidth:850}}><TableHead><TableRow>{["Post","Platform","Approved revision","Due (Dubai)","Expiry (Dubai)","Readiness","Action"].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead>
            <TableBody>{visible.map(p=><TableRow key={p.id}><TableCell>{p.title}</TableCell><TableCell><SocialPlatformIcon platform={p.platformId}/></TableCell><TableCell>{p.revisionNumber}</TableCell><TableCell>{date(p.dueAt)}</TableCell><TableCell>{date(p.expiresAt)}</TableCell><TableCell><Stack spacing={.5}><Chip size="small" label={labels[p.state]||p.state}/>{p.dispatch&&<Chip size="small" color={p.dispatch.state==="PUBLISHED"?"success":p.dispatch.state==="UNCERTAIN"||p.dispatch.state==="SENDING"?"warning":"default"} label={p.dispatch.state.replaceAll("_"," ")}/>}</Stack></TableCell><TableCell><Button onClick={()=>navigate("/manage-posts?postId="+encodeURIComponent(p.postId))}>Open record</Button><Button disabled={busy} onClick={()=>setExecution(p)}>Publication details</Button></TableCell></TableRow>)}</TableBody></Table></TableContainer>
            {!visible.length&&<Typography sx={{p:3,textAlign:"center"}} color="text.secondary">{data?"No matching queue records.":error?"Queue unavailable.":"Loading queue…"}</Typography>}
        </Paper>
        {execution&&<ExecutionDialog key={execution.id} target={execution} onClose={()=>{setExecution(null);void load();}}/>}
    </Stack>;
}

/** Administrator-managed, local n8n notification delivery. Keys are ephemeral
 * input state, never browser persistence. No controls authorize publication. */
import {useCallback,useEffect,useRef,useState} from "react";
import {Alert,Box,Button,Chip,Dialog,DialogActions,DialogContent,DialogTitle,FormControlLabel,MenuItem,Paper,Stack,Switch,Table,TableBody,TableCell,TableContainer,TableHead,TableRow,TextField,Typography} from "@mui/material";
import {api} from "../../auth/session";
const statusNames={PENDING:"Pending",SENDING:"Sending",DELIVERED:"Acknowledged",UNCERTAIN:"Uncertain",FAILED:"Failed locally",CANCELLED:"Cancelled"};
const color=s=>s==="DELIVERED"?"success":s==="UNCERTAIN"||s==="FAILED"?"warning":"default";
const dates=value=>value?new Intl.DateTimeFormat("en-AE",{timeZone:"Asia/Dubai",dateStyle:"medium",timeStyle:"short"}).format(new Date(value)):"—";
const panel={p:{xs:2,md:2.5},borderRadius:3,minWidth:0};
const actionNames={POST_SUBMIT:"Approval requested",POST_APPROVE:"Approval granted",POST_REJECT:"Approval rejected",PUBLICATION_CONFIRMED:"Publication confirmed",PUBLICATION_UNCERTAIN:"Publication uncertain",PUBLICATION_BLOCKED:"Publication blocked",PUBLICATION_MANUAL_RECORDED:"Manual publication reported",ANALYTICS_SYNC_FINISHED:"Analytics batch finished",AUTOMATION_TEST_REQUESTED:"Test notification"};
export default function AutomationPage(){
    const [control,setControl]=useState(null),[draft,setDraft]=useState(null),[key,setKey]=useState(""),[clearKey,setClearKey]=useState(false),[show,setShow]=useState(false);
    const [jobs,setJobs]=useState(null),[state,setState]=useState("all"),[cursor,setCursor]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[retry,setRetry]=useState(null);
    const generation=useRef(0);
    const loadControl=useCallback(async()=>{try{const c=await api("/automation/control");setControl(c);setDraft(c);setKey("");setClearKey(false);setShow(false);}catch(e){setError(e.message);}},[]);
    const loadJobs=useCallback(async()=>{const tag=++generation.current;try{const j=await api("/automation/jobs?"+new URLSearchParams({state,limit:"50",...(cursor?{cursor}:{})}));if(tag===generation.current)setJobs(j);}catch(e){if(tag===generation.current)setError(e.message);}},[state,cursor]);
    const cancelJobs=useCallback(()=>{generation.current++;},[]);
    useEffect(()=>{const t=setTimeout(loadControl,0);return()=>clearTimeout(t);},[loadControl]);
    useEffect(()=>{const initial=setTimeout(loadJobs,0),timer=setInterval(loadJobs,10000);return()=>{cancelJobs();clearTimeout(initial);clearInterval(timer);};},[loadJobs,cancelJobs]);
    const update=(name,value)=>setDraft(d=>({...d,[name]:value}));
    const changed=Boolean(draft&&control&&(["enabled","approvalAlerts","publishingAlerts","analyticsAlerts"].some(k=>draft[k]!==control[k])||key||clearKey));
    async function save(){
        if(!draft)return;setBusy(true);setError("");setNotice("");
        try{
            const value=await api("/automation/control",{method:"POST",body:{version:control.version,enabled:draft.enabled,approvalAlerts:draft.approvalAlerts,publishingAlerts:draft.publishingAlerts,analyticsAlerts:draft.analyticsAlerts,...(key?{key}:{}),...(clearKey?{clearKey:true}:{})}});
            setControl(value);setDraft(value);setKey("");setShow(false);setClearKey(false);setNotice("Automation settings saved.");await loadJobs();
        }catch(e){setError(e.message);}finally{setBusy(false);}
    }
    function generate(){
        const bytes=crypto.getRandomValues(new Uint8Array(32));setKey(Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join(""));setClearKey(false);setShow(true);setNotice("Copy this new key into your local n8n Header Auth credential before saving.");
    }
    async function copyKey(){try{await navigator.clipboard.writeText(key);setNotice("Key copied. Paste it into the n8n credential, then clear your clipboard.");}catch{setError("Clipboard unavailable. Reveal and copy the key manually.");}}
    async function action(path,body,message){setBusy(true);setError("");setNotice("");try{await api(path,{method:"POST",body});setNotice(message);setRetry(null);await loadJobs();}catch(e){setError(e.message);}finally{setBusy(false);}}
    return <Stack spacing={2} sx={{minWidth:0}}>
        <Alert severity="info">Workflow automation sends notification events to local n8n only. It cannot approve posts, authorize publication, modify content or use social media credentials. Keep n8n separate from publishing access.</Alert>
        {error&&<Alert severity="error" onClose={()=>setError("")}>{error}</Alert>}{notice&&<Alert severity="success" onClose={()=>setNotice("")}>{notice}</Alert>}
        <Paper variant="outlined" sx={panel}><Stack spacing={2}>
            <Stack direction="row" sx={{alignItems:"center",gap:1,flexWrap:"wrap"}}><Typography variant="h6" sx={{flex:1}}>Local n8n connection</Typography><Chip color={control?.enabled?"success":"default"} label={!control?"Checking automation":control.enabled?"Automation enabled":"Automation disabled"}/><Chip label={control?.configured?"Key configured":"No key configured"}/></Stack>
            <TextField label="Production webhook URL" value={control?.webhookUrl||"http://127.0.0.1:5678/webhook/aosmm-events"} fullWidth slotProps={{input:{readOnly:true}}}/>
            <Typography variant="body2" color="text.secondary">Import the bundled notification-only workflow, create Header Auth named X-AOSMM-Webhook-Key, set the same secret here and activate the workflow. Use the production URL rather than the test URL.</Typography>
            <Stack direction={{xs:"column",sm:"row"}} spacing={1}>
                <TextField label="New shared key (64 hex characters)" type={show?"text":"password"} autoComplete="new-password" value={key} fullWidth onChange={e=>{setKey(e.target.value);setClearKey(false);}} slotProps={{htmlInput:{maxLength:64}}}/>
                <Button disabled={!draft||busy} variant="outlined" onClick={generate}>Generate key</Button><Button disabled={!key} onClick={()=>setShow(v=>!v)}>{show?"Hide key":"Show key"}</Button><Button disabled={!key} onClick={copyKey}>Copy key</Button>
            </Stack>
            {draft&&<><FormControlLabel control={<Switch checked={draft.enabled} disabled={busy} onChange={e=>update("enabled",e.target.checked)}/>} label="Enable automatic notifications"/>
            <Box sx={{display:"grid",gridTemplateColumns:{xs:"1fr",md:"repeat(3,minmax(0,1fr))"},gap:1}}>
                {[["approvalAlerts","Approval notifications"],["publishingAlerts","Publishing results and failures"],["analyticsAlerts","Analytics sync completed"]].map(([k,label])=><FormControlLabel key={k} control={<Switch checked={draft[k]} disabled={busy} onChange={e=>update(k,e.target.checked)}/>} label={label}/>)}
            </Box>
            <Typography variant="caption" color="text.secondary">Only events after the latest settings save are eligible. Saving changes cancels old pending notifications. An in-flight request may finish before settings are saved. Existing delivery history is retained.</Typography></>}
            {clearKey&&<Alert severity="warning">Saving will disable notifications and remove the stored key.</Alert>}
            <Stack direction="row" sx={{flexWrap:"wrap",gap:1}}>
                <Button variant="contained" disabled={!changed||busy||Boolean(key&&!/^[a-f0-9]{64}$/.test(key))} onClick={save}>Save automation settings</Button>
                <Button disabled={busy||!control} onClick={loadControl}>Reload settings</Button>
                <Button disabled={!control?.configured||busy} color="warning" onClick={()=>{setClearKey(true);setKey("");update("enabled",false);}}>Remove key</Button>
                <Button variant="outlined" disabled={!control?.enabled||changed||busy} onClick={()=>action("/automation/test",{},"Test notification queued. Watch the delivery history.")}>Queue test notification</Button>
            </Stack>
        </Stack></Paper>
        <Box sx={{display:"grid",gridTemplateColumns:{xs:"repeat(2,minmax(0,1fr))",md:"repeat(4,minmax(0,1fr))"},gap:2}}>{["PENDING","DELIVERED","UNCERTAIN","FAILED"].map(k=><Paper key={k} variant="outlined" sx={panel}><Typography color="text.secondary" variant="body2">{statusNames[k]}</Typography><Typography variant="h5" sx={{color:"#0B1D36",fontWeight:700}}>{jobs?jobs.counts[k]??0:"—"}</Typography></Paper>)}</Box>
        <Paper variant="outlined" sx={panel}><Stack spacing={1.5}>
            <Typography variant="h6">Workflow delivery history</Typography><Typography variant="body2" color="text.secondary">Acknowledged means the local webhook returned the exact event ID. It does not verify a separate email, message or external task. Uncertain deliveries are never automatically retried.</Typography>
            <Stack direction="row" sx={{flexWrap:"wrap",gap:1}}><TextField select label="Delivery status" size="small" value={state} onChange={e=>{setState(e.target.value);setCursor(null);}} sx={{minWidth:160}}><MenuItem value="all">All records</MenuItem>{Object.entries(statusNames).map(([k,v])=><MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField><Button onClick={loadJobs} disabled={busy}>Refresh history</Button><Button disabled={!cursor||busy} onClick={()=>setCursor(null)}>First page</Button><Button disabled={!jobs?.nextCursor||busy} onClick={()=>setCursor(jobs.nextCursor)}>Next page</Button></Stack>
            <TableContainer><Table size="small" sx={{minWidth:780}}><TableHead><TableRow>{["Event","Occurred (Dubai)","Status","Attempts","Result","Action"].map(k=><TableCell key={k}>{k}</TableCell>)}</TableRow></TableHead><TableBody>{jobs?.items.map(j=><TableRow key={j.eventId}><TableCell>{actionNames[j.action]||j.action}<Typography variant="caption" sx={{display:"block",overflowWrap:"anywhere"}}>{j.eventId}</Typography></TableCell><TableCell>{dates(j.occurredAt)}</TableCell><TableCell><Chip size="small" color={color(j.state)} label={statusNames[j.state]||j.state}/></TableCell><TableCell>{j.attempts}</TableCell><TableCell>{j.reason.replaceAll("_"," ")}</TableCell><TableCell><Button disabled={busy||!control?.enabled||j.configurationVersion!==control.version||j.attempts>=3||!["FAILED","UNCERTAIN"].includes(j.state)} onClick={()=>setRetry(j)}>Review retry</Button></TableCell></TableRow>)}</TableBody></Table></TableContainer>
            {!jobs?.items.length&&<Typography color="text.secondary" sx={{py:2,textAlign:"center"}}>{jobs?"No workflow delivery records.":"Loading delivery history…"}</Typography>}
        </Stack></Paper>
        {retry&&<Dialog open onClose={busy?undefined:()=>setRetry(null)}><DialogTitle>Retry notification?</DialogTitle><DialogContent><Alert severity="warning">A prior request may have reached n8n. Inspect the workflow execution history first; retry only if repeating the notification is safe. The same event ID is reused.</Alert><Typography sx={{mt:2,overflowWrap:"anywhere"}}>{retry.eventId}</Typography></DialogContent><DialogActions><Button disabled={busy} onClick={()=>setRetry(null)}>Cancel</Button><Button variant="contained" disabled={busy} onClick={()=>action("/automation/jobs/"+retry.eventId+"/retry",{attempts:retry.attempts,confirmation:"RETRY_NOTIFICATION"},"Notification queued for reviewed retry.")}>Confirm retry</Button></DialogActions></Dialog>}
    </Stack>;
}

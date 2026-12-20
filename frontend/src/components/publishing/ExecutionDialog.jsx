/** Monitor the durable dispatch. Explicit authorization remains only for legacy or exception targets. */
import {useEffect,useState} from "react";
import {Alert,Button,Chip,Dialog,DialogActions,DialogContent,DialogTitle,Stack,TextField,Typography} from "@mui/material";
import {api} from "../../auth/session";
const official={facebook:"https://www.facebook.com/",instagram:"https://www.instagram.com/",threads:"https://www.threads.com/",tiktok:"https://www.tiktok.com/upload",x:"https://x.com/compose/post"};
const labels={ARMED:"Authorized · waiting for due time",BLOCKED:"Blocked before publication",CANCELLED:"Authorization cancelled",SENDING:"Sending or interrupted · do not retry",UNCERTAIN:"Outcome uncertain · do not retry",PUBLISHED:"Provider confirmed publication",MANUAL:"Manual handoff · not published",MANUAL_RECORDED:"Administrator reported publication (unverified)"};
const rearm=[undefined,"BLOCKED","CANCELLED"];
const time=value=>value?new Date(value).toLocaleString("en-AE",{timeZone:"Asia/Dubai"}):"—";
export default function ExecutionDialog({target,onClose}){
    const [data,setData]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false),[reference,setReference]=useState(""),[notice,setNotice]=useState("");
    const path="/execution/"+encodeURIComponent(target.id);
    useEffect(()=>{
        let active=true;
        api(path).then(result=>{if(active)setData(result);}).catch(e=>{if(active)setError(e.message);});
        return()=>{active=false;};
    },[path]);
    async function reload(){setBusy(true);try{setData(await api(path));setError("");}catch(e){setError(e.message);}finally{setBusy(false);}}
    async function change(operation,body={}){
        setBusy(true);setError("");setConfirm(false);
        try{setData(await api(path+"/"+operation,{method:"POST",body:{version:data.dispatch?.version??0,...body}}));}
        catch(e){setError(e.message);}
        finally{setBusy(false);}
    }
    async function download(asset){
        try{const blob=await api("/workspace/media/"+encodeURIComponent(asset.id)+"/file",{responseType:"blob"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=asset.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
        catch(e){setNotice(e.message);}
    }
    const state=data?.dispatch?.state,canArm=data?.mode&&data.connection?.status==="VERIFIED"&&!data.guard&&rearm.includes(state),canManual=data&&!data.guard&&(rearm.includes(state)||state==="MANUAL")&&data.manualDue;
    return <Dialog open onClose={busy?undefined:onClose} maxWidth="sm" fullWidth>
        <DialogTitle>Publication execution</DialogTitle>
        <DialogContent><Stack spacing={2}>
            {error&&<Alert severity="error">{error}</Alert>}
            {!data?<Typography color="text.secondary">Checking approved revision…</Typography>:<>
                <Typography variant="h6">{data.title}</Typography>
                <Typography variant="body2">Destination: {data.platformId} · Due (Dubai): {time(data.dueAt)}</Typography>
                <Chip label={labels[state]||"Not authorized"} color={state==="PUBLISHED"?"success":state==="UNCERTAIN"||state==="SENDING"?"warning":"default"} sx={{alignSelf:"flex-start"}}/>
                {data.dispatch&&<Typography variant="caption">Last event: {time(data.dispatch.updatedAt)} · {data.dispatch.reason.replaceAll("_"," ")}</Typography>}
                {data.dispatch?.externalPostId&&<Typography sx={{overflowWrap:"anywhere"}}>External reference: {data.dispatch.externalPostId}</Typography>}
                {data.guard&&<Alert severity="warning">Blocked: {data.guard.replaceAll("_"," ")}</Alert>}
                {data.connection?.displayName&&<Typography>Verified identity: {data.connection.displayName} ({data.connection.accountId})</Typography>}
                <TextField label="Approved caption" value={data.caption} multiline minRows={3} slotProps={{input:{readOnly:true}}}/>
                {data.media.map(asset=><Typography key={asset.id} variant="body2" sx={{overflowWrap:"anywhere"}}>{asset.name}</Typography>)}
                {["INSTAGRAM_PHOTO","THREADS_PHOTO"].includes(data.mode)&&<Alert severity="info">Approved image will be temporarily hosted on Cloudinary as a JPEG. Publishing uses the existing approval and requires an eligible Meta credential.</Alert>}
                {data.mode==="INSTAGRAM_PHOTO_STORY"&&<Alert severity="info">The approved Story image is temporarily hosted as a 9:16 JPEG on Cloudinary, padded without cropping. No separate caption is published.</Alert>}
                {["INSTAGRAM_VIDEO_STORY","INSTAGRAM_REEL"].includes(data.mode)&&<Alert severity="info">The validated MP4 is temporarily hosted publicly on Cloudinary. Free-plan usage is checked before upload.</Alert>}
                {!data.mode&&<Alert severity="info">This content needs manual publishing. Check the destination, file type and size, one-file limit, Story captions (must be blank for automatic publishing), and optional Cloudinary configuration.</Alert>}
                {data.dispatch?.reason==="VIDEO_VALIDATION_FAILED"&&<Alert severity="warning">Video validation failed. Ensure FFprobe is installed and available to the backend; use one 9:16 H.264 MP4, 4–60 seconds, at most 20 MiB with supported frame rate and audio.</Alert>}
                {data.mode&&!canArm&&rearm.includes(state)&&!data.guard&&<Alert severity="info">Connect and verify the destination in Settings, then review this exceptional target before authorizing. Publishing permissions must also be granted by Meta.</Alert>}
                {canArm&&!confirm&&<Alert severity="info">This is an older approval or a destination that was not armed at approval time, was blocked, or was cancelled. New eligible approvals are authorized automatically.</Alert>}{canArm&&!confirm&&<Button variant="contained" disabled={busy} onClick={()=>setConfirm(true)}>Authorize scheduled publication</Button>}
                {canArm&&confirm&&<><Alert severity="warning">This authorizes one actual external post to the displayed account at its due time (immediately if already due), when the backend is running. The provider must grant publishing permission. A lost response will not be resent.</Alert><Button variant="contained" color="warning" disabled={busy} onClick={()=>change("authorize",{connectionVersion:data.connection.version,expectedAccountId:data.connection.accountId,confirmation:"AUTHORIZE_PUBLICATION"})}>Confirm external publication</Button><Button onClick={()=>setConfirm(false)}>Back</Button></>}
                {state==="ARMED"&&<Button disabled={busy} color="error" onClick={()=>change("cancel")}>Cancel authorization</Button>}
                {["SENDING","UNCERTAIN"].includes(state)&&<Alert severity="warning">Check the official account before taking any further action. AOSMM will not repeat this request, even after a restart. Do not publish a duplicate.</Alert>}
                {canManual&&state!=="MANUAL"&&<Button disabled={busy||confirm} onClick={()=>change("manual")}>Reserve manual handoff</Button>}
                {state==="MANUAL"&&<>
                    <Alert severity="info">This target is reserved for manual publishing and will never be sent automatically. Recheck the guard and approved content before posting.</Alert>
                    {!data.guard&&<><Button onClick={async()=>{try{await navigator.clipboard.writeText(data.caption);setNotice("Caption copied.");}catch{setNotice("Select and copy the caption manually.");}}}>Copy approved caption</Button>
                    {data.media.map(asset=><Button key={asset.id} onClick={()=>download(asset)}>Download {asset.name}</Button>)}
                    <Button component="a" href={official[data.platformId]} target="_blank" rel="noopener noreferrer">Open official site</Button></>}
                    <TextField label="Actual post ID or reference" value={reference} onChange={e=>setReference(e.target.value)} slotProps={{htmlInput:{maxLength:180}}}/>
                    <Typography variant="caption">Record only after actual manual publication. This is a self-reported receipt, not verified analytics.</Typography>
                    <Button disabled={busy||!reference.trim()} onClick={()=>change("manual-receipt",{reference:reference.trim(),confirmation:"I_PUBLISHED_MANUALLY"})}>I published manually — record receipt</Button>
                </>}
                {notice&&<Alert severity="info">{notice}</Alert>}
            </>}
        </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={reload}>Refresh status</Button><Button disabled={busy} onClick={onClose}>Close</Button></DialogActions>
    </Dialog>;
}

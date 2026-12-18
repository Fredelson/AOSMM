/** Explicit confirmation for bulk schedule and repeat-draft generation. */
import { useState,useRef } from "react";
import { Alert,Box,Button,Dialog,DialogActions,DialogContent,DialogTitle,MenuItem,TextField,Typography } from "@mui/material";
import { batchSlots } from "../../utils/planning";
import { dubaiToday } from "../../utils/scheduleUtils";
import usePostStore from "../../stores/usePostStore";
export default function BatchPlanningDialog({mode,items,onClose,onSaved}){
    const [date,setDate]=useState(dubaiToday),[time,setTime]=useState("10:00"),[interval,setInterval]=useState(1440),[count,setCount]=useState(3),[busy,setBusy]=useState(false),[error,setError]=useState("");
    const lock=useRef(false),repeat=usePostStore(s=>s.repeat),mutate=usePostStore(s=>s.mutate),repeating=mode==="repeat";
    let slots=[],validation="";
    try{slots=batchSlots(date,time,repeating?Number(count):items.length,Number(interval));}catch(e){validation=e.message;}
    const expiryError=slots.some((slot,i)=>{const expiry=items[repeating?0:i]?.values?.expiresOn;return expiry&&slot.scheduleDate>expiry;});
    async function commit(){
        if(lock.current||validation||expiryError)return;
        lock.current=true;setBusy(true);setError("");
        try{
            if(repeating)await repeat(items[0],date,time,Number(count),Number(interval));
            else await mutate(items,"bulkSchedule",{slots:Object.fromEntries(items.map((p,i)=>[p.id,slots[i]]))});
            onSaved(repeating?`${slots.length} recurring drafts saved. Each requires approval.`:`${slots.length} schedules saved. Previous approvals must be renewed.`);
        }catch(e){setError(e.issues?.map(i=>i.message).join("; ")||e.message);}finally{lock.current=false;setBusy(false);}
    }
    return <Dialog open onClose={busy?undefined:onClose} fullWidth maxWidth="sm">
        <DialogTitle>{repeating?"Create recurring drafts":"Bulk schedule selected posts"}</DialogTitle>
        <DialogContent dividers sx={{display:"grid",gap:2}}>
            <Typography>{repeating?items[0]?.values?.title:`${items.length} selected posts`} · Asia/Dubai</Typography>
            <Box sx={{display:"grid",gridTemplateColumns:{xs:"1fr",sm:"1fr 1fr"},gap:2}}>
                <TextField type="date" label="First Dubai date" value={date} onChange={e=>setDate(e.target.value)} slotProps={{inputLabel:{shrink:true},htmlInput:{min:dubaiToday()}}}/>
                <TextField type="time" label="First Dubai time" value={time} onChange={e=>setTime(e.target.value)} slotProps={{inputLabel:{shrink:true}}}/>
            </Box>
            {repeating&&<TextField type="number" label="Number of draft occurrences" value={count} onChange={e=>setCount(e.target.value)} slotProps={{htmlInput:{min:1,max:50}}}/>}
            <TextField select label="Interval between posts" value={interval} onChange={e=>setInterval(Number(e.target.value))}>{[[15,"15 minutes"],[30,"30 minutes"],[60,"1 hour"],[360,"6 hours"],[1440,"Daily"],[10080,"Weekly"]].map(([value,label])=><MenuItem key={value} value={value}>{label}</MenuItem>)}</TextField>
            {slots.length>0&&<Box sx={{maxHeight:230,overflowY:"auto"}}>{slots.map((slot,i)=><Typography key={slot.scheduledAt} variant="body2" sx={{py:.5,overflowWrap:"anywhere"}}>{i+1}. {slot.scheduleDate} {slot.scheduleTime} · {items[repeating?0:i]?.values?.title}</Typography>)}</Box>}
            {(error||validation||expiryError)&&<Alert severity="error">{error||validation||"One or more dates exceed the promotion expiry."}</Alert>}
            <Alert severity="info">{repeating?"Creates individual drafts in one transaction. No approval is copied; repeated generation of the same source and time is rejected.":"All selected changes commit together. Drafts remain drafts; other selected posts return to pending approval."}</Alert>
        </DialogContent><DialogActions><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="contained" disabled={busy||Boolean(validation)||expiryError} onClick={commit}>{busy?"Saving…":repeating?"Create recurring drafts":"Confirm bulk schedule"}</Button></DialogActions>
    </Dialog>;
}

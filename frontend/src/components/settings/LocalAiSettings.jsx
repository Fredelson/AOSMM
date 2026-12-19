/** Server-owned AI controls, separate from ordinary browser preferences. */
import {useEffect,useState} from "react";
import {Alert,Button,Chip,FormControlLabel,MenuItem,Stack,Switch,TextField,Typography} from "@mui/material";
import {api} from "../../auth/session";
export default function LocalAiSettings(){
    const [control,setControl]=useState(null),[models,setModels]=useState([]),[enabled,setEnabled]=useState(false),[model,setModel]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(null),[status,setStatus]=useState(null);
    useEffect(()=>{
        let active=true;
        Promise.all([api("/ai/status"),api("/ai/operational-status")]).then(([c,s])=>{if(active){setControl(c);setEnabled(c.enabled);setModel(c.model||"");setStatus(s);}}).catch(e=>{if(active)setMessage({severity:"error",text:e.message});});
        return ()=>{active=false;};
    },[]);
    async function refresh(){
        setBusy(true);setMessage(null);
        try{const c=await api("/ai/status");setControl(c);setEnabled(c.enabled);setModel(c.model||"");setStatus(await api("/ai/operational-status"));setModels((await api("/ai/models")).models);setMessage({severity:"success",text:"Local model list refreshed."});}
        catch(e){setMessage({severity:"warning",text:e.message});}finally{setBusy(false);}
    }
    async function save(){
        setBusy(true);setMessage(null);
        try{const c=await api("/ai/control",{method:"POST",body:{version:control.version,enabled,model:model||null}});setControl(c);setEnabled(c.enabled);setModel(c.model||"");setStatus(await api("/ai/operational-status"));setMessage({severity:"success",text:"Server AI settings saved."});}
        catch(e){setMessage({severity:"error",text:e.message});}finally{setBusy(false);}
    }
    return <Stack spacing={1.5}>
        <Alert severity="info">Install Ollama separately, disable its cloud features, and keep it on 127.0.0.1:11434. Only locally installed models are listed. No AI is needed for ordinary content creation.</Alert>
        {status&&<Stack direction="row" spacing={1} sx={{flexWrap:"wrap"}}><Chip label={status.localCoreReady?"Local database ready":"Database unavailable"} color={status.localCoreReady?"success":"warning"}/><Chip label="Approval required"/><Chip label="Public deployment not enabled"/></Stack>}
        {message&&<Alert severity={message.severity}>{message.text}</Alert>}
        <Typography variant="body2">Server AI: {control?control.enabled?"Enabled":"Disabled":"Not loaded"}</Typography>
        <Button variant="outlined" onClick={refresh} disabled={busy}>Refresh local models</Button>
        <FormControlLabel control={<Switch checked={enabled} onChange={e=>setEnabled(e.target.checked)} disabled={!control||busy}/>} label="Enable local AI draft generation"/>
        <TextField select fullWidth label="Installed local model" value={model} onChange={e=>setModel(e.target.value)} disabled={!control||busy}>
            <MenuItem value="">No model selected</MenuItem>{[...new Set([...models,...(model?[model]:[])])].map(v=><MenuItem key={v} value={v}>{v}</MenuItem>)}
        </TextField>
        <Button variant="contained" disabled={!control||busy||(enabled&&!model)||(enabled===control?.enabled&&model===(control?.model||""))} onClick={save}>Save server AI settings</Button>
    </Stack>;
}

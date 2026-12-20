/** Credentials are never stored in the settings store, browser storage or URL. */
import {useRef,useState} from "react";
import {Alert,Button,Chip,Stack,TextField,Typography} from "@mui/material";
import {api} from "../../auth/session";

import {healthLabels} from "../../hooks/useSocialConnections";
export default function SocialConnectionPanel({platform,row,onUpdate}){
    const secret=useRef(null);
    const [expected,setExpected]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(null);
    const manual=["tiktok","x"].includes(platform);
    const status=row?.status||(manual?"MANUAL_ONLY":"DISCONNECTED");
    async function run(action){
        if(!row||busy||manual)return;
        const token=secret.current?.value||"";
        if(action==="connect"&&(!expected.trim()||!token.trim())){
            setMessage({severity:"warning",text:"Enter the expected identity and access token."});return;
        }
        if(secret.current)secret.current.value="";
        setBusy(true);setMessage(null);
        try{
            const next=await api("/social/"+platform+"/"+action,{method:"POST",body:{version:row.version,...(action==="connect"?{expectedIdentity:expected.trim(),accessToken:token.trim()}:{})}});
            onUpdate(next);
            setMessage({severity:next.status==="VERIFIED"||next.status==="DISCONNECTED"?"success":"warning",text:next.status==="DISCONNECTED"?"Local credential removed. Revoke it in the provider dashboard if needed.":healthLabels[next.status]||"Connection updated."});
        }catch(error){setMessage({severity:"error",text:error.message});}
        finally{setBusy(false);}
    }
    return <Stack spacing={1} sx={{minWidth:0}}>
        <Stack direction="row" sx={{alignItems:"center",gap:1,flexWrap:"wrap"}}>
            <Chip size="small" color={status==="VERIFIED"?"success":status==="MANUAL_ONLY"||status==="REAUTH_REQUIRED"?"warning":"default"} label={healthLabels[status]||"Not connected"}/>
            {!manual&&<Chip size="small" label="Publishing permission unverified"/>}
        </Stack>
        {manual?<Typography variant="body2" color="text.secondary">{platform==="x"?"Paid API disabled.":"Internal Direct Post not eligible."} Prepare approved posts in the publishing queue and publish manually in the official app or website.</Typography>:<>
            {row?.displayName&&<Typography variant="body2" sx={{overflowWrap:"anywhere"}}>Verified identity: {row.displayName} · {row.externalAccountId}</Typography>}
            <Typography variant="caption" color="text.secondary">Last check: {row?.lastCheckedAt?new Date(row.lastCheckedAt).toLocaleString("en-AE",{timeZone:"Asia/Dubai"}):"Not checked"} · Token expiry: Not provided by identity check</Typography>
            <TextField size="small" label={platform==="facebook"?"Expected Facebook Page ID":platform==="instagram"?"Expected Instagram Account ID or username":"Expected account username"} value={expected} onChange={e=>setExpected(e.target.value)} disabled={busy} fullWidth slotProps={{htmlInput:{maxLength:100,autoComplete:"off"}}}/>
            <TextField size="small" label="Official access token" type="password" inputRef={secret} disabled={busy} fullWidth autoComplete="off" slotProps={{htmlInput:{maxLength:4096,spellCheck:false}}}/>
            <Typography variant="caption" color="text.secondary">Use an authorized {platform==="facebook"?"Page access token":platform==="instagram"?"Instagram Unified Login system-user token (enter numeric Instagram Account ID) or legacy Instagram Login professional-account token (enter username)":"Threads access token"}. Only enter it here, never in chat or settings handles.</Typography>
            <Stack direction="row" sx={{gap:1,flexWrap:"wrap"}}>
                <Button variant="contained" disabled={busy||!row} onClick={()=>void run("connect")}>{status==="DISCONNECTED"?"Verify and connect":"Replace credential"}</Button>
                <Button disabled={busy||!row||status==="DISCONNECTED"} onClick={()=>void run("recheck")}>Recheck identity</Button>
                <Button color="error" disabled={busy||!row||status==="DISCONNECTED"} onClick={()=>void run("disconnect")}>Disconnect locally</Button>
            </Stack>
        </>}
        {message&&<Alert severity={message.severity}>{message.text}</Alert>}
    </Stack>;
}

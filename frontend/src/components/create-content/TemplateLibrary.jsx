/** Save, insert and remove caption/hashtag templates locally. */
import { useState, useEffect } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from "@mui/material";
import { listTemplates, storeTemplate, removeTemplate, subscribeTemplates } from "../../utils/planningLibrary";
export default function TemplateLibrary({caption,onApply}) {
    const [open,setOpen]=useState(false),[rows,setRows]=useState([]),[name,setName]=useState(""),[text,setText]=useState(""),[kind,setKind]=useState("caption"),[error,setError]=useState("");
    useEffect(()=>{const refresh=()=>{try{setRows(listTemplates());}catch{setError("Unable to read saved templates.");}};refresh();return subscribeTemplates(refresh);},[]);
    function add(){try{storeTemplate(name,text,kind);setName("");setText("");setError("");}catch(e){setError(e.message);}}
    function apply(row){
        const result=row.kind==="hashtags"?[caption,row.text].filter(Boolean).join("\n"):row.text;
        if(result.length>5000){setError("Combined caption exceeds 5000 characters.");return;}
        if(row.kind==="caption"&&caption&&!window.confirm("Replace the current caption with this template?"))return;
        onApply(result);setOpen(false);
    }
    return <><Button size="small" variant="outlined" onClick={()=>{setOpen(true);setError("");}}>Caption & hashtag library</Button>
        <Dialog open={open} onClose={()=>setOpen(false)} fullWidth maxWidth="sm">
            <DialogTitle>Caption & hashtag library</DialogTitle>
            <DialogContent dividers sx={{display:"grid",gap:2}}>
                {error&&<Alert severity="error">{error}</Alert>}
                {rows.length===0&&<Typography color="text.secondary">No templates saved yet.</Typography>}
                {rows.map(row=><Box key={row.id} sx={{border:1,borderColor:"divider",p:1.5,borderRadius:2,overflowWrap:"anywhere"}}><Typography fontWeight={700}>{row.name} · {row.kind}</Typography><Typography variant="body2" sx={{whiteSpace:"pre-wrap"}}>{row.text}</Typography><Button onClick={()=>apply(row)}>Use template</Button><Button color="error" onClick={()=>{if(window.confirm("Delete this template? Saved posts will not change.")){try{removeTemplate(row.id);}catch(e){setError(e.message);}}}}>Delete template</Button></Box>)}
                <Typography variant="h6">Save a reusable template</Typography>
                <TextField select label="Template type" value={kind} onChange={e=>setKind(e.target.value)}><MenuItem value="caption">Caption</MenuItem><MenuItem value="hashtags">Hashtags</MenuItem></TextField>
                <TextField label="Template name" value={name} onChange={e=>setName(e.target.value)} slotProps={{htmlInput:{maxLength:80}}}/>
                <TextField multiline minRows={3} label="Template text" value={text} onChange={e=>setText(e.target.value)} slotProps={{htmlInput:{maxLength:5000}}}/>
                <Button onClick={()=>setText(caption||"")}>Copy current caption</Button><Button variant="contained" onClick={add} disabled={!name.trim()||!text.trim()}>Save template</Button>
            </DialogContent><DialogActions><Button onClick={()=>setOpen(false)}>Close</Button></DialogActions>
        </Dialog></>;
}

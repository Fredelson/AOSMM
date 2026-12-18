/** Campaign and expiry metadata on the same form as the post, never a separate draft. */
import { Autocomplete, Box, TextField } from "@mui/material";
import { useController } from "react-hook-form";
import usePostStore from "../../stores/usePostStore";
export default function PlanningFields({control}) {
    const {field:campaign}=useController({control,name:"campaign"});
    const {field:expiry}=useController({control,name:"expiresOn"});
    const posts=usePostStore(s=>s.posts);
    const names=[...new Set(posts.map(p=>p.values?.campaign?.trim()).filter(Boolean))].sort();
    return <Box sx={{display:"grid",gap:2,gridTemplateColumns:{xs:"1fr",sm:"1fr 1fr"}}}>
        <Autocomplete freeSolo options={names} inputValue={campaign.value||""} onInputChange={(_,v)=>campaign.onChange(v.slice(0,100))} onChange={(_,v)=>campaign.onChange((v||"").slice(0,100))} renderInput={params=><TextField {...params} label="Campaign (optional)" size="small" helperText="Select an existing campaign or enter a new name."/>}/>
        <TextField type="date" label="Promotion expiry (Dubai)" size="small" value={expiry.value||""} onChange={e=>expiry.onChange(e.target.value)} slotProps={{inputLabel:{shrink:true}}} helperText="Optional. Content cannot be submitted for a later date."/>
    </Box>;
}

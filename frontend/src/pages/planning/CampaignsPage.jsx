/** Campaigns are real groups of saved posts; creating a campaign begins a draft. */
import { useState } from "react";
import { Alert,Box,Button,Chip,Paper,Stack,TextField,Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import usePostStore from "../../stores/usePostStore";
import { campaignGroups } from "../../utils/planning";
export default function CampaignsPage() {
    const posts=usePostStore(s=>s.posts),status=usePostStore(s=>s.status),error=usePostStore(s=>s.error),load=usePostStore(s=>s.load);
    const [name,setName]=useState(""),[search,setSearch]=useState("");
    const navigate=useNavigate();
    const groups=campaignGroups(posts).filter(g=>g.name.toLowerCase().includes(search.toLowerCase()));
    const create=campaign=>navigate("/create-content",{state:{campaign}});
    return <Stack spacing={2} sx={{minWidth:0}}>
        <Paper variant="outlined" sx={{p:2,borderRadius:3}}>
            <Typography variant="h6">Start a campaign</Typography>
            <Box sx={{display:"flex",flexWrap:"wrap",gap:1,mt:1}}><TextField size="small" label="Campaign name" value={name} onChange={e=>setName(e.target.value)} slotProps={{htmlInput:{maxLength:100}}} sx={{flex:"1 1 180px"}}/><Button variant="contained" disabled={!name.trim()} onClick={()=>create(name.trim())}>Create campaign post</Button></Box>
            <Typography color="text.secondary" variant="caption">Campaigns appear here after saving their first post. Add the same campaign to more posts from Create Content.</Typography>
        </Paper>
        <TextField size="small" label="Search campaigns" value={search} onChange={e=>setSearch(e.target.value)}/>
        {error&&<Alert severity="error" action={<Button onClick={()=>load().catch(()=>{})}>Retry</Button>}>{error}</Alert>}
        <Box sx={{display:"grid",gap:2,gridTemplateColumns:{xs:"1fr",md:"repeat(2,minmax(0,1fr))",xl:"repeat(3,minmax(0,1fr))"}}}>
            {groups.map(g=><Paper key={g.name} variant="outlined" sx={{p:2.5,borderRadius:3,minWidth:0}}><Typography variant="h6" sx={{overflowWrap:"anywhere"}}>{g.name}</Typography><Typography variant="body2" color="text.secondary">{g.posts.length} saved posts</Typography><Stack direction="row" useFlexGap spacing={1} sx={{my:2,flexWrap:"wrap"}}>{g.platforms.map(p=><Chip key={p} size="small" label={p}/>)}</Stack><Typography>Pending approval: {g.pending}</Typography><Typography>Scheduled: {g.scheduled}</Typography><Typography>Published records: {g.published}</Typography><Typography variant="caption" color="text.secondary">External engagement: N/A until connected</Typography><Box sx={{display:"flex",gap:1,mt:2,flexWrap:"wrap"}}><Button variant="contained" onClick={()=>create(g.name)}>Add content</Button><Button onClick={()=>navigate("/manage-posts?campaign="+encodeURIComponent(g.name))}>View posts</Button></Box></Paper>)}
        </Box>
        {status==="loading"?<Typography>Loading shared records…</Typography>:!groups.length&&!error&&<Alert severity="info">No matching campaigns. Create a campaign post to get started.</Alert>}
    </Stack>;
}

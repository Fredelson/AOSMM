/** Explicit, administrator-only migration from the original browser stores.
 * The originals are never deleted. Imported approvals are untrusted historical metadata.
 */
import {useState} from 'react';
import {Alert,Box,Button,Paper,Stack,Typography} from '@mui/material';
import {readMedia} from '../../utils/mediaDatabase';
import {readPosts} from '../../utils/postDatabase';
import {uploadFile,createSharedPost} from '../../api/workspace';
import usePostStore from '../../stores/usePostStore';
import useMediaLibraryStore from '../../stores/useMediaLibraryStore';
import {sessionGeneration,requireSessionGeneration} from '../../auth/session';
import {announce} from '../../utils/localSync';
export default function ImportBrowserPage(){
    const [snapshot,setSnapshot]=useState(null),[busy,setBusy]=useState(false),[report,setReport]=useState(null);
    async function scan(){
        setBusy(true);setReport(null);
        try{const [media,posts]=await Promise.all([readMedia(),readPosts()]);setSnapshot({media,posts});}
        catch(e){setReport({error:e.message});}
        finally{setBusy(false);}
    }
    async function migrate(){
        if(!snapshot||!window.confirm('Copy browser records to the shared database? All imported posts become drafts requiring new administrator approval. The originals will remain intact.'))return;
        setBusy(true);const started=sessionGeneration();let media=0,posts=0;const errors=[];
        for(const r of snapshot.media){
            try{requireSessionGeneration(started);const file=r.file instanceof File?r.file:new File([r.file],r.name,{type:r.type,lastModified:r.lastModified});
                await uploadFile(file,r.displayName);media++;}
            catch(e){errors.push('Media '+r.name+': '+e.message);}
        }
        for(const p of snapshot.posts){
            try{
                requireSessionGeneration(started);
                const history=(p.approvalHistory||[]).slice(0,200).map(h=>({action:String(h.action||'').slice(0,40),at:String(h.at||'').slice(0,50),
                    ...(h.reason?{reason:String(h.reason).slice(0,1000)}:{}),...(h.from?{from:String(h.from).slice(0,40)}:{}),...(h.to?{to:String(h.to).slice(0,40)}:{})}));
                await createSharedPost(p.values,'draft',{sourceId:String(p.id),originalStatus:String(p.status||'unknown'),originalCreatedAt:String(p.createdAt||''),originalUpdatedAt:String(p.updatedAt||''),history});posts++;
            }catch(e){errors.push('Post '+(p.values?.title||p.id)+': '+e.message);}
        }
        await Promise.allSettled([usePostStore.getState().load(),useMediaLibraryStore.getState().hydrate()]);
        announce('posts');announce('media');setReport({media,posts,errors});setBusy(false);
    }
    return <Stack spacing={2}><Typography variant="h4" fontWeight={700}>Import Browser Data</Typography>
        <Alert severity="info">Open this page in the original browser and address used before Step 19. Scan your existing drafts and media, then copy them into SQL Server. Browser data is not erased. Repeat the import safely if needed.</Alert>
        <Alert severity="warning">Each imported post becomes a draft. Previous local approvals are retained as history only, never as permission to publish.</Alert>
        <Paper variant="outlined" sx={{p:3,borderRadius:3}}><Stack sx={{alignItems:"flex-start"}} spacing={2}>
            <Button variant="outlined" onClick={scan} disabled={busy}>Scan browser records</Button>
            {snapshot&&<><Typography>{snapshot.posts.length} posts and {snapshot.media.length} media records found.</Typography><Button variant="contained" onClick={migrate} disabled={busy||!(snapshot.posts.length+snapshot.media.length)}>Import into database</Button></>}
            {busy&&<Typography>Working… keep this page open.</Typography>}
            {report?.error&&<Alert severity="error">{report.error}</Alert>}
            {report?.errors&&<><Alert severity={report.errors.length?'warning':'success'}>{report.posts} posts and {report.media} media processed (including duplicates). {report.errors.length} failures.</Alert>{report.errors.map((e,i)=><Box key={i}><Typography color="error" sx={{overflowWrap:'anywhere'}}>{e}</Typography></Box>)}</>}
        </Stack></Paper></Stack>;
}

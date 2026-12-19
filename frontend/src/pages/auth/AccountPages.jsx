/** Admin-only account management, activity, SQL review list and own sessions. */
import { useEffect,useState,useCallback } from 'react';
import { Alert,Box,Button,Chip,Dialog,DialogActions,DialogContent,DialogTitle,Paper,Stack,Table,TableBody,TableCell,TableContainer,TableHead,TableRow,TextField,Typography } from '@mui/material';
import { api,revokeSession,changePassword } from '../../auth/session';
const date=value=>value?new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Dubai'}):'—';
function useRecords(path){
    const [rows,setRows]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(true);
    const reload=useCallback(async()=>{
        setBusy(true);setError('');
        try{setRows(await api(path));}catch(e){setError(e.message);}finally{setBusy(false);}
    },[path]);
    useEffect(()=>{void Promise.resolve().then(reload);},[reload]);
    return {rows,error,setError,busy,reload};
}
function Records({columns,children,state}){
    return <Stack spacing={2}>{state.error&&<Alert severity="error">{state.error}</Alert>}
        <Box><Button onClick={state.reload} disabled={state.busy}>Refresh</Button></Box>
        <TableContainer component={Paper} variant="outlined"><Table size="small"><TableHead><TableRow>{columns.map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{children}</TableBody></Table></TableContainer>
        {!state.rows.length&&<Typography color="text.secondary">{state.busy?'Loading…':'No records.'}</Typography>}</Stack>;
}
export function UsersPage(){
    const state=useRecords('/admin/users');
    const [dialog,setDialog]=useState(null),[form,setForm]=useState({displayName:'',email:'',password:''}),[busy,setBusy]=useState(false),[error,setError]=useState('');
    function open(row=null){setForm({displayName:row?.displayName||'',email:row?.email||'',password:''});setDialog({row});setError('');}
    async function update(id,body){setBusy(true);try{await api('/admin/users/'+id,{method:'PATCH',body});await state.reload();}catch(e){state.setError(e.message);}finally{setBusy(false);}}
    async function submit(event){event.preventDefault();setBusy(true);setError('');try{
        const row=dialog.row;
        if(row)await api('/admin/users/'+row.id,{method:'PATCH',body:{displayName:form.displayName,...(form.password?{password:form.password}:{})}});
        else await api('/admin/users',{method:'POST',body:form});
        setDialog(null);setForm({displayName:'',email:'',password:''});await state.reload();
    }catch(e){setError(e.message);}finally{setBusy(false);}}
    return <Stack spacing={3}><Alert severity="info">Create staff accounts with a temporary password. Staff must choose a new password after signing in. The administrator account cannot be disabled here.</Alert>
        <Box><Button variant="contained" onClick={()=>open()}>Create staff account</Button></Box>
        <Records state={state} columns={['Name','Email','Role','Status','Last sign-in (Dubai)','Actions']}>{state.rows.map(row=><TableRow key={row.id}><TableCell>{row.displayName}</TableCell><TableCell>{row.email}</TableCell><TableCell>{row.roles.join(', ')}</TableCell><TableCell><Chip size="small" label={row.enabled?'Active':'Disabled'} color={row.enabled?'success':'default'}/></TableCell><TableCell>{date(row.lastLoginAt)}</TableCell><TableCell>{row.roles.includes('STAFF')&&!row.roles.includes('ADMINISTRATOR')&&<><Button disabled={busy} onClick={()=>open(row)}>Edit / reset</Button><Button disabled={busy} color={row.enabled?'error':'primary'} onClick={()=>update(row.id,{enabled:!row.enabled})}>{row.enabled?'Disable':'Enable'}</Button></>}</TableCell></TableRow>)}</Records>
        <Dialog open={Boolean(dialog)} onClose={()=>!busy&&setDialog(null)} fullWidth maxWidth="sm"><Box component="form" onSubmit={submit}><DialogTitle>{dialog?.row?'Edit staff':'Create staff account'}</DialogTitle><DialogContent><Stack spacing={2} sx={{pt:1}}>{error&&<Alert severity="error">{error}</Alert>}<TextField label="Display name" required value={form.displayName} onChange={e=>setForm({...form,displayName:e.target.value})}/><TextField label="Email" type="email" required disabled={Boolean(dialog?.row)} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/><TextField label={dialog?.row?'Reset password (optional)':'Temporary password'} type="password" autoComplete="new-password" required={!dialog?.row} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} helperText="At least 12 characters"/></Stack></DialogContent><DialogActions><Button disabled={busy} onClick={()=>setDialog(null)}>Cancel</Button><Button type="submit" variant="contained" disabled={busy}>Save</Button></DialogActions></Box></Dialog>
    </Stack>;
}
export function ActivityPage(){
    const state=useRecords('/admin/activity');
    return <Records state={state} columns={['Date (Dubai)','Action','Account','Entity','Record ID']}>{state.rows.map(row=><TableRow key={row.id}><TableCell>{date(row.createdAt)}</TableCell><TableCell>{row.action}</TableCell><TableCell>{row.actor?.email||'Unknown account'}</TableCell><TableCell>{row.entityType}</TableCell><TableCell sx={{overflowWrap:'anywhere'}}>{row.entityId||'—'}</TableCell></TableRow>)}</Records>;
}
export function SessionsPage(){
    const state=useRecords('/auth/sessions');
    const [current,setCurrent]=useState(''),[next,setNext]=useState(''),[confirm,setConfirm]=useState('');
    async function submit(e){e.preventDefault();try{if(next!==confirm)throw Error('Passwords do not match.');await changePassword(current,next);}catch(err){state.setError(err.message);}finally{setCurrent('');setNext('');setConfirm('');}}
    async function revoke(row){try{await revokeSession(row.id,row.current);if(!row.current)await state.reload();}catch(err){state.setError(err.message);}}
    return <Stack spacing={3}><Records state={state} columns={['Session','Created (Dubai)','Last refresh (Dubai)','Expires (Dubai)','Action']}>{state.rows.map(row=><TableRow key={row.id}><TableCell>{row.current?'Current session':'Other session'}</TableCell><TableCell>{date(row.createdAt)}</TableCell><TableCell>{date(row.lastUsedAt)}</TableCell><TableCell>{date(row.expiresAt)}</TableCell><TableCell><Button color="error" onClick={()=>revoke(row)}>Revoke</Button></TableCell></TableRow>)}</Records>
        <Paper component="form" variant="outlined" onSubmit={submit} sx={{p:3,maxWidth:500}}><Stack spacing={2}><Typography variant="h6">Change password</Typography><TextField type="password" autoComplete="current-password" label="Current password" required value={current} onChange={e=>setCurrent(e.target.value)}/><TextField type="password" autoComplete="new-password" label="New password" required value={next} onChange={e=>setNext(e.target.value)}/><TextField type="password" autoComplete="new-password" label="Confirm password" required value={confirm} onChange={e=>setConfirm(e.target.value)}/><Button type="submit" variant="contained">Change password and sign out all sessions</Button></Stack></Paper></Stack>;
}

/** SQL revisions are separate from the pre-existing browser planning workspace. */
export function DatabaseReviewsPage(){
    const state=useRecords('/admin/revisions');
    const [review,setReview]=useState(null),[notes,setNotes]=useState(''),[busy,setBusy]=useState(false);
    async function decide(){
        setBusy(true);try{
            await api('/admin/revisions/'+review.row.id+'/decision',{method:'POST',body:{decision:review.decision,notes}});
            setReview(null);setNotes('');await state.reload();
        }catch(e){state.setError(e.message);}finally{setBusy(false);}
    }
    return <Stack spacing={3}><Alert severity="info">These are database revisions, not browser drafts. External publishing requires separate authorization in the Publishing Queue. Media-containing SQL revisions cannot be approved until secure media preview is implemented.</Alert>
        {state.error&&<Alert severity="error">{state.error}</Alert>}
        <Box><Button onClick={state.reload} disabled={state.busy}>Refresh SQL revisions</Button></Box>
        {state.rows.map(row=><Paper key={row.id} variant="outlined" sx={{p:2,overflowWrap:'anywhere'}}><Stack spacing={1.5}>
            <Typography variant="h6">{row.title} · revision {row.revisionNumber}</Typography><Typography sx={{whiteSpace:'pre-wrap'}}>{row.caption}</Typography>
            {row.targets.map(t=><Box key={t.platformId}><Typography fontWeight={600}>{t.platformId} · {date(t.scheduledAt)}</Typography><Typography sx={{whiteSpace:'pre-wrap'}}>{t.caption||row.caption}</Typography></Box>)}
            {row.media.map((m,i)=><Typography key={i} variant="body2">{m.name} (media preview unavailable)</Typography>)}
            <Box><Button disabled={Boolean(row.media.length)||busy} onClick={()=>{setReview({row,decision:'APPROVED'});setNotes('');}}>Approve</Button><Button color="error" disabled={busy} onClick={()=>{setReview({row,decision:'REJECTED'});setNotes('');}}>Reject</Button></Box>
        </Stack></Paper>)}
        {!state.rows.length&&<Typography color="text.secondary">{state.busy?'Loading…':'No SQL revisions awaiting review.'}</Typography>}
        <Dialog open={Boolean(review)} onClose={()=>!busy&&setReview(null)} fullWidth maxWidth="sm"><DialogTitle>Confirm {review?.decision.toLowerCase()}</DialogTitle><DialogContent><Stack spacing={2} sx={{pt:1}}><Typography>{review?.row.title}</Typography><TextField multiline minRows={3} label="Review notes" value={notes} onChange={e=>setNotes(e.target.value)} required={review?.decision==='REJECTED'}/></Stack></DialogContent><DialogActions><Button onClick={()=>setReview(null)} disabled={busy}>Cancel</Button><Button variant="contained" disabled={busy||(review?.decision==='REJECTED'&&!notes.trim())} onClick={decide}>Confirm</Button></DialogActions></Dialog>
    </Stack>;
}

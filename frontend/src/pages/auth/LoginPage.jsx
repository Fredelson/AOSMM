/** Sign-in screen uses the established Alpha Omega navy/gold palette. */
import { useState } from 'react';
import { Alert,Box,Button,Paper,Stack,TextField,Typography } from '@mui/material';
import { ShieldCheck } from 'lucide-react';
import { signIn,useSession,changePassword,signOut } from '../../auth/session';
import { colors } from '../../theme/colors';
import { branding } from '../../config/branding';

export default function LoginPage({changeRequired=false}){
    const startupError=useSession(s=>s.error);
    const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[next,setNext]=useState(''),[confirm,setConfirm]=useState('');
    const [busy,setBusy]=useState(false),[error,setError]=useState('');
    async function submit(event){
        event.preventDefault();setBusy(true);setError('');
        try{
            if(changeRequired){if(next!==confirm)throw Error('New passwords do not match.');await changePassword(password,next);}
            else await signIn(email,password);
        }catch(e){setError(e.message);}finally{setBusy(false);setPassword('');setNext('');setConfirm('');}
    }
    return <Box sx={{minHeight:'100dvh',display:'grid',gridTemplateColumns:{xs:'1fr',md:'1fr 1fr'},bgcolor:colors.brand.navy}}>
        <Stack sx={{justifyContent:'center',alignItems:'center',px:4,py:5,color:'white',textAlign:'center',background:'radial-gradient(ellipse at 50% 15%, #244c74, #0B1D36 65%)'}} spacing={3}>
            <Box component="img" src={branding.logo} alt="Alpha Omega" sx={{width:100,height:100,objectFit:'contain',bgcolor:'white',borderRadius:3,p:1}}/>
            <Typography variant="h3" fontWeight={700} color={colors.brand.gold}>Alpha Omega</Typography>
            <Typography variant="h5">Social Media Marketing Manager</Typography>
            <Typography sx={{maxWidth:410,color:'#DCE5F0'}}>Plan campaigns, manage content and review every post before publishing.</Typography>
        </Stack>
        <Box sx={{display:'grid',placeItems:'center',bgcolor:'#F5F7FA',p:{xs:2,sm:5}}}>
            <Paper component="form" onSubmit={submit} elevation={0} sx={{width:'100%',maxWidth:440,p:{xs:3,sm:5},border:'1px solid #E2E8F0',borderRadius:3}}>
                <Stack spacing={2.5}><Box sx={{color:colors.brand.goldDark}}><ShieldCheck size={36}/></Box>
                    <Typography variant="h4" fontWeight={700}>{changeRequired?'Change password':'Welcome back'}</Typography>
                    <Typography color="text.secondary">{changeRequired?'Choose your own password before opening the workspace.':'Sign in to your AOSMM account.'}</Typography>
                    {(error||startupError)&&<Alert severity="error">{error||startupError}</Alert>}
                    {!changeRequired&&<TextField label="Email address" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/>}
                    <TextField label={changeRequired?'Temporary password':'Password'} type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/>
                    {changeRequired&&<><TextField label="New password" type="password" autoComplete="new-password" helperText="At least 12 characters" value={next} onChange={e=>setNext(e.target.value)} required/><TextField label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></>}
                    <Button type="submit" size="large" variant="contained" disabled={busy}>{busy?'Please wait…':changeRequired?'Change password':'Sign in'}</Button>
                    {changeRequired?<Button onClick={()=>signOut().catch(e=>setError(e.message))}>Sign out</Button>:<Typography variant="caption" color="text.secondary">Accounts are created by your administrator. Public registration is disabled.</Typography>}
                </Stack>
            </Paper>
        </Box>
    </Box>;
}

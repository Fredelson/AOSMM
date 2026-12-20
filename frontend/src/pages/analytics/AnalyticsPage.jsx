/** Step 13: local content and approval reporting; external engagement is unavailable. */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Paper, Typography, TextField, MenuItem, CircularProgress, Table, TableHead, TableBody, TableRow, TableCell, TableContainer, Tabs, Tab } from '@mui/material';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import SocialEngagement from './SocialEngagement';
import usePostStore from '../../stores/usePostStore';
import { displayStatus } from '../../utils/postWorkflow';
import { day, summarize, csv, statusLabels, platformLabels } from '../../utils/analytics';
const palette=['#94A3B8','#D4AF37','#15803D','#DC2626','#2563EB','#0B1D36','#9333EA','#64748B'];
const panel={p:2.5,borderRadius:3,minWidth:0};
function Metric({label,value}) {return <Paper variant="outlined" sx={panel}><Typography color="text.secondary" variant="body2">{label}</Typography><Typography variant="h4" sx={{color:'#0B1D36',fontWeight:700,mt:1}}>{value}</Typography></Paper>;}
function Distribution({title,data,pie=false}) {
    const nonzero=data.filter(d=>d.value>0);
    return <Paper variant="outlined" sx={panel}><Typography variant="h6">{title}</Typography>{nonzero.length ? <Box sx={{height:230,minWidth:0}}><ResponsiveContainer width="100%" height="100%">{pie ? <PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>{data.map((d,i)=><Cell key={d.name} fill={palette[i%palette.length]}/>)}</Pie><Tooltip/></PieChart> : <BarChart data={data} margin={{bottom:20}}><XAxis dataKey="name" tick={{fontSize:10}} interval={0}/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="value" fill="#D4AF37"/></BarChart>}</ResponsiveContainer></Box> : <Typography color="text.secondary" sx={{py:5,textAlign:'center'}}>No matching records.</Typography>}{data.map((d,i)=><Box key={d.name} sx={{display:'flex',alignItems:'center',gap:1,py:0.4}}><Box sx={{width:9,height:9,borderRadius:'50%',bgcolor:pie?palette[i%palette.length]:'#D4AF37'}}/><Typography variant="body2" sx={{flex:1}}>{d.name}</Typography><Typography variant="body2">{d.value}</Typography></Box>)}</Paper>;
}
function LocalAnalytics() {
    const posts=usePostStore(s=>s.posts), load=usePostStore(s=>s.load), storeError=usePostStore(s=>s.error);
    const [range,setRange]=useState(()=>({from:day(Date.now()-29*86400000),to:day(Date.now())}));
    const [platform,setPlatform]=useState('all');
    const [loading,setLoading]=useState(true),[error,setError]=useState('');
    const [revision,setRevision]=useState(0);
    // Load the same persisted records as Manage Posts; never write analytics data.
    useEffect(()=>{let active=true; load().then(()=>{if(active)setLoading(false);}).catch(e=>{if(active){setError(e.message||'Unable to load posts');setLoading(false);}});return()=>{active=false;};},[load,revision]);
    const valid=!range.from||!range.to||range.from<=range.to;
    const report=summarize(posts,range.from,range.to,platform);
    const count=status=>report.rows.filter(p=>displayStatus(p)===status).length;
    function refresh(){setLoading(true);setError('');setRevision(v=>v+1);}
    function exportReport(kind){
        const rows=kind==='approval' ? [['Post ID','Title','Decision','Dubai date','UTC timestamp','Reason'],...report.decisions.map(e=>[e.id,e.title,e.action,day(e.at),e.at,e.reason])] : [['Post ID','Title','Created Dubai date','Current status','Type','Platforms','Scheduled UTC'],...report.rows.map(p=>[p.id,p.values?.title,day(p.createdAt),statusLabels[displayStatus(p)]||'Unknown',p.values?.contentType,(p.values?.platforms||[]).join('; '),p.scheduledAt])];
        const url=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`AOSMM-${kind}-${range.from||'all'}-${range.to||'all'}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    const disabled=loading||Boolean(error||storeError)||!valid;
    return <Box sx={{display:'grid',gap:2,minWidth:0,'@media print':{color:'#000',bgcolor:'#fff','& .analytics-controls':{display:'none'}}}}>
        <Paper className="analytics-controls" variant="outlined" sx={{...panel,display:'flex',flexWrap:'wrap',gap:1.5,alignItems:'center'}}>
            <TextField size="small" type="date" label="From (Dubai)" value={range.from} onChange={e=>setRange(r=>({...r,from:e.target.value}))} slotProps={{inputLabel:{shrink:true}}}/>
            <TextField size="small" type="date" label="To (Dubai)" value={range.to} onChange={e=>setRange(r=>({...r,to:e.target.value}))} slotProps={{inputLabel:{shrink:true}}}/>
            <TextField select size="small" label="Platform" value={platform} onChange={e=>setPlatform(e.target.value)} sx={{minWidth:145}}><MenuItem value="all">All platforms</MenuItem>{Object.entries(platformLabels).map(([id,name])=><MenuItem key={id} value={id}>{name}</MenuItem>)}</TextField>
            <Button onClick={()=>setRange({from:'',to:''})}>All time</Button><Button onClick={refresh} disabled={loading}>Refresh</Button><Button variant="contained" disabled={disabled} onClick={()=>exportReport('content')}>Content CSV</Button><Button variant="outlined" disabled={disabled} onClick={()=>exportReport('approval')}>Approval CSV</Button><Button disabled={disabled} onClick={()=>window.print()}>Print / PDF</Button>
        </Paper>
        {!valid&&<Alert severity="error">Start date must not follow end date.</Alert>}{(error||storeError)&&<Alert severity="error">{error||storeError}</Alert>}{loading&&<CircularProgress size={28}/>}
        {!disabled&&<>
            <Typography variant="body2" color="text.secondary">Report: {range.from||'All dates'} to {range.to||'Present / future records'} · {platformLabels[platform]||'All platforms'} · Dubai timezone. Content counts use creation dates and current statuses; decisions use decision dates. Platform counts include all placements of matching posts.</Typography>
            <Box sx={{display:'grid',gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',md:'repeat(3,minmax(0,1fr))',xl:'repeat(6,minmax(0,1fr))'},gap:2}}>{[['Total content',report.rows.length],['Published records',count('published')],['Scheduled',count('scheduled')],['Approval rate',report.rate===null?'—':`${report.rate.toFixed(1)}%`],['Engagement','—'],['Reach','—']].map(([label,value])=><Metric key={label} label={label} value={value}/>)}</Box>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Content creation activity</Typography><Typography variant="caption">Posts created per active day; no inferred publishing dates.</Typography>{report.trend.length?<Box sx={{height:260}}><ResponsiveContainer width="100%" height="100%"><BarChart data={report.trend}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date" tick={{fontSize:10}}/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" name="Created" fill="#D4AF37"/></BarChart></ResponsiveContainer></Box>:<Typography sx={{py:5}} color="text.secondary">No content created in this range.</Typography>}</Paper>
            <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'repeat(2,minmax(0,1fr))'},gap:2}}><Distribution title="Current post status" data={report.statuses} pie/><Distribution title="Platform distribution" data={report.platforms}/><Distribution title="Content types" data={report.types}/><Distribution title="Recorded approval decisions" data={[{name:'Approved',value:report.approved},{name:'Rejected',value:report.rejected}]}/></Box>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Approval history</Typography><Typography variant="caption">Decision rate counts decisions, not unique posts. Deleted records and unrecorded legacy decisions are excluded.</Typography><TableContainer><Table size="small"><TableHead><TableRow>{['Post','Decision','Dubai date','Reason'].map(x=><TableCell key={x}>{x}</TableCell>)}</TableRow></TableHead><TableBody>{[...report.decisions].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,50).map((e,i)=><TableRow key={`${e.id}-${i}`}><TableCell>{e.title}</TableCell><TableCell>{e.action}</TableCell><TableCell>{day(e.at)}</TableCell><TableCell sx={{overflowWrap:'anywhere',maxWidth:300}}>{e.reason||'—'}</TableCell></TableRow>)}</TableBody></Table></TableContainer><Typography variant="caption">Showing up to 50 decisions; CSV includes all {report.decisions.length} matching decisions.</Typography></Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Social media engagement</Typography><Alert severity="info" sx={{my:2}}>Actual measurements are available in Social media insights. Content and approval counts are separate from measured engagement.</Alert><Box sx={{display:'grid',gridTemplateColumns:{xs:'repeat(2,1fr)',md:'repeat(4,1fr)'},gap:2}}>{['Likes','Comments','Shares','Clicks','Impressions','Followers','Click-through rate','Reach'].map(label=><Metric key={label} label={label} value="—"/>)}</Box></Paper>
            <Paper variant="outlined" sx={panel}><Typography variant="h6">Top-performing content</Typography><Typography color="text.secondary" sx={{py:3}}>Performance rankings are unavailable in this content report. Open Social media insights for measured performance.</Typography></Paper>
        </>}
    </Box>;
}

/** Preserve content reporting and expose the SQL-backed social analytics view. */
export default function AnalyticsPage(){
    const [tab,setTab]=useState(0);
    return <Box sx={{display:"grid",gap:2,minWidth:0,"@media print":{"& .analytics-controls":{display:"none"}}}}>
        <Paper variant="outlined" sx={{borderRadius:3,minWidth:0}} className="analytics-controls"><Tabs value={tab} onChange={(_,v)=>setTab(v)} variant="scrollable" scrollButtons="auto"><Tab label="Content & approvals"/><Tab label="Social media insights"/></Tabs></Paper>
        {tab===0?<LocalAnalytics/>:<SocialEngagement/>}
    </Box>;
}

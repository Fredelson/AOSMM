/** Step 14: preserve approved dashboard layout while displaying persisted records. */
import { Alert, Box, Button, LinearProgress, Stack, Typography } from "@mui/material";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Zap } from "lucide-react";
import DashboardSection from "../../components/dashboard/DashboardSection";
import DashboardStats from "../../components/dashboard/DashboardStats";
import ContentPlanner from "../../components/dashboard/ContentPlanner";
import PublishingTimeline from "../../components/dashboard/PublishingTimeline";
import ConnectedAccounts from "../../components/dashboard/ConnectedAccounts";
import QuickActions from "../../components/dashboard/QuickActions";
import { DASHBOARD_CONFIG } from "../../constants/dashboard";
import usePostStore from "../../stores/usePostStore";
import useSettingsStore from "../../stores/useSettingsStore";
import { dashboardMetrics, plannerRecords, timelineRecords } from "../../utils/dashboardRecords";
import { planningAccounts } from "../../utils/accountConfiguration";
import {useSocialConnections,healthLabels} from "../../hooks/useSocialConnections";
import {useSession,isAdmin} from "../../auth/session";
import useDubaiClock from "../../hooks/useDubaiClock";

export default function DashboardPage() {
    const {posts,status,error,load} = usePostStore();
    const settings = useSettingsStore(s => s.values);
    const navigate = useNavigate();
    const administrator=useSession(s=>isAdmin(s.user));
    const social=useSocialConnections(administrator);
    const accounts=planningAccounts(settings).map(a=>{const row=social.data?.items?.find(x=>x.platformId===a.id);return row&&row.status!=="DISCONNECTED"?{...a,accountName:row.displayName||a.accountName,status:healthLabels[row.status]||a.status}:a;});
    const now = useDubaiClock();
    const planner = useMemo(() => plannerRecords(posts), [posts]);
    const pending = posts.filter(p => p.status === "pendingApproval").length;
    return <Stack spacing={DASHBOARD_CONFIG.sectionGap} sx={{width:"100%",minWidth:0}}>
        <Typography variant="caption" color="text.secondary" sx={{textAlign:"right"}}>Shared database records · Publication status from saved receipts</Typography>
        {status === "loading" && <LinearProgress aria-label="Loading saved posts"/>}
        {status === "error" && <Alert severity="error" action={<Button onClick={()=>void load().catch(()=>{})}>Retry</Button>}>{error} Last available records may be shown.</Alert>}
        <DashboardStats stats={dashboardMetrics(posts,status==="ready")}/>
        {pending > 0 && <Alert severity="warning" action={<Button onClick={()=>navigate("/approval-center")}>Review posts</Button>}>{pending} {pending===1?"post requires":"posts require"} manual approval.</Alert>}
        <Box sx={{display:"grid",gridTemplateColumns:{xs:"minmax(0,1fr)",lg:"minmax(0,1.8fr) minmax(320px,1fr)",xl:"minmax(0,2.15fr) minmax(340px,1fr)"},gap:DASHBOARD_CONFIG.sectionGap,alignItems:"start",minWidth:0}}>
            <Stack spacing={DASHBOARD_CONFIG.sectionGap} sx={{minWidth:0}}>
                <DashboardSection title="Content Planner" subtitle="Your scheduled content at a glance." icon={CalendarDays}>
                    <ContentPlanner posts={planner}/>
                </DashboardSection>
                <DashboardSection title="Quick Actions" subtitle="Get started with your most common tasks." icon={Zap}><QuickActions/></DashboardSection>
            </Stack>
            <Stack spacing={DASHBOARD_CONFIG.sectionGap} sx={{minWidth:0}}>
                <PublishingTimeline activities={timelineRecords(planner,now)}/>
                <ConnectedAccounts accounts={accounts}/>
            </Stack>
        </Box>
    </Stack>;
}

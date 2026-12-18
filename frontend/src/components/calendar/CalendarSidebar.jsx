/** Step 8.11: compose the existing sidebar with real monthly statistics. */
import { Box, Paper, Button } from "@mui/material";
import { Zap, PlusCircle, Copy, CalendarClock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import CalendarContentSummary from "./CalendarContentSummary";
import CalendarUpcomingPosts from "./CalendarUpcomingPosts";
import { colors } from "../../theme/colors";
import SectionHeader from "../common/SectionHeader";
const panel = { p: 2, borderRadius: "14px", minWidth: 0 };
export default function CalendarSidebar({ selected, month, loading, error, events, filtered, onPostClick, onQuickAction, busy }) {
    const navigate = useNavigate();
    return <Box sx={{ display: "grid", gap: 1.5, alignContent: "start", minWidth: 0 }}>
        <CalendarUpcomingPosts selected={selected} loading={loading} error={error} events={events} filtered={filtered} onPostClick={onPostClick}/>
        <CalendarContentSummary month={month} events={events} loading={loading} error={error} filtered={filtered}/>
        <Paper variant="outlined" sx={panel}>
            <SectionHeader icon={Zap} title="Quick Actions"/>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 1, mt: 2 }}>
                {[{label:"Create Content",Icon:PlusCircle,action:()=>navigate("/create-content", { state: { calendarDate: selected } })},{label:"Duplicate Post",Icon:Copy,action:()=>onQuickAction("duplicate")},{label:"Reschedule",Icon:CalendarClock,action:()=>onQuickAction("reschedule")}].map(({label,Icon,action}) => <Button key={label} variant="outlined" disabled={!action || busy} onClick={action} sx={{ minWidth: 0, minHeight: 88, px: 0.5, display: "flex", flexDirection: "column", gap: 1, fontSize: "0.75rem", lineHeight: 1.2, color: colors.text.primary, borderColor: colors.border.light }}><Icon size={24} color={colors.brand.goldDark}/>{label}</Button>)}
            </Box>
        </Paper>
    </Box>;
}

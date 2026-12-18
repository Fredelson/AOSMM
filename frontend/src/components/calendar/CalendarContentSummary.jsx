/** Step 8.11: actual monthly content distribution, not publishing analytics. */
import { useMemo } from "react";
import { Box, Paper, Typography, Divider, Skeleton } from "@mui/material";
import { ChartNoAxesColumn } from "lucide-react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import SectionHeader from "../common/SectionHeader";
import { calendarStatistics } from "../../utils/calendarStatistics";

export default function CalendarContentSummary({ month, events, loading, error, filtered }) {
    const monthKey = month.format("YYYY-MM");
    const { uniquePosts, placements, data } = useMemo(() => calendarStatistics(events, monthKey), [events, monthKey]);
    // Only nonzero segments are rendered; the legend always lists supported platforms.
    const segments = data.filter(item => item.count > 0);
    return <Paper variant="outlined" sx={{ p: 2, borderRadius: "14px", minWidth: 0 }}>
        <SectionHeader icon={ChartNoAxesColumn} title="Content Summary" subtitle={month.format("MMM YYYY")}/>
        {loading ? <Box sx={{ py: 2 }}><Skeleton variant="rounded" height={150}/><Typography variant="caption">Loading saved posts…</Typography></Box>
            : error ? <Typography color="error" variant="body2" sx={{ py: 2 }}>Statistics unavailable. Retry loading posts above.</Typography>
            : <>
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 2, py: 2 }}>
                    {/* Explicit dimensions prevent zero-height responsive chart containers. */}
                    <Box role="img" aria-label={`${placements} platform placements across ${uniquePosts} unique posts`} sx={{ position: "relative", width: 144, height: 144, flexShrink: 0 }}>
                        {placements > 0 ? <ResponsiveContainer width="100%" height="100%">
                            <PieChart><Pie data={segments} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={49} outerRadius={68} stroke="none" isAnimationActive={false}>
                                {segments.map(item => <Cell key={item.id} fill={item.color}/>)}
                            </Pie><Tooltip formatter={(value, name) => [`${value} placements`, name]}/></PieChart>
                        </ResponsiveContainer> : <Box sx={{ position: "absolute", inset: 4, border: "19px solid #E2E8F0", borderRadius: "50%" }}/>}
                        <Box sx={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center", pointerEvents: "none" }}>
                            <Typography variant="h5" fontWeight={700}>{placements}</Typography><Typography variant="caption" color="text.secondary">Placements</Typography>
                        </Box>
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 120 }}>
                        {data.map(item => <Box key={item.id} sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1 }}>
                            <Box sx={{ width: 9, height: 9, flexShrink: 0, borderRadius: "50%", bgcolor: item.color }}/>
                            <Typography variant="body2" sx={{ flex: 1 }}>{item.name}</Typography>
                            <Typography variant="caption" fontWeight={700}>{item.count}</Typography>
                            <Typography variant="caption" color="text.secondary">({item.percentage.toFixed(1)}%)</Typography>
                        </Box>)}
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}><Box sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: "#25D366" }}/><Typography variant="body2" sx={{ flex: 1 }}>WhatsApp</Typography><Typography variant="caption">—</Typography></Box>
                    </Box>
                </Box>
                <Divider/>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 1, py: 1.5 }}>
                    <Box><Typography variant="caption" color="text.secondary">Unique posts</Typography><Typography variant="h6">{uniquePosts}</Typography></Box>
                    <Box><Typography variant="caption" color="text.secondary">Platform placements</Typography><Typography variant="h6">{placements}</Typography></Box>
                </Box>
                {!uniquePosts && <Typography variant="body2" color="text.secondary">{filtered ? "No scheduled posts match your filters this month." : "No scheduled posts this month."}</Typography>}
                <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>Dubai calendar month{filtered ? " · Matching posts, all their platforms" : ""}. WhatsApp integration is not enabled.</Typography>
            </>}
    </Paper>;
}

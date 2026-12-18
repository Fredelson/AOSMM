/** Step 9.3: reusable responsive statistic card. */
import { Box, Paper, Skeleton, Typography } from "@mui/material";
import { colors } from "../../theme/colors";

export default function MediaStatsCard({ label, value, description, icon: Icon, accent, tint, loading }) {
    return <Paper variant="outlined" sx={{ p: 2, borderRadius: "14px", minWidth: 0, borderColor: colors.border.light }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
            <Typography variant="body2" color="text.secondary">{label}</Typography>
            <Box sx={{ p: 1.25, display: "grid", placeItems: "center", bgcolor: tint, color: accent, borderRadius: 2, flexShrink: 0 }}><Icon size={24} aria-hidden="true" /></Box>
        </Box>
        {/* Never display an invented zero while storage is loading. */}
        <Typography component="div" variant="h5" sx={{ color: colors.brand.navy, fontWeight: 700, mt: 1, overflowWrap: "anywhere" }}>
            {loading ? <Skeleton width="65%" /> : value}
        </Typography>
        <Typography variant="caption" color="text.secondary">{description}</Typography>
    </Paper>;
}

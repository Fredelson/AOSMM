/** Responsive grid of committed IndexedDB records, newest first. */
import { useMemo } from "react";
import { Box, Typography } from "@mui/material";
import MediaAssetCard from "./MediaAssetCard";
export default function MediaAssetGrid({ records }) {
    // Copy before sorting to avoid mutating the Zustand store.
    const ordered = useMemo(() => [...records].sort((a, b) => (Date.parse(b.uploadedAt) || 0) - (Date.parse(a.uploadedAt) || 0)), [records]);
    return <Box role="region" aria-label="Saved media">
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0,1fr)", sm: "repeat(2,minmax(0,1fr))", lg: "repeat(3,minmax(0,1fr))", xl: "repeat(4,minmax(0,1fr))" } }}>
            {ordered.map(record => <MediaAssetCard key={record.id} record={record} />)}
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>Showing {ordered.length} saved media files</Typography>
    </Box>;
}

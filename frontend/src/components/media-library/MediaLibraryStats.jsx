/** Step 9.3: live metrics from the shared persistent library. */
import { useMemo } from "react";
import { Box } from "@mui/material";
import { Layers, Image, Video, HardDrive } from "lucide-react";
import { calculateMediaStatistics, mediaPercentage } from "../../utils/mediaStatistics";
import { formatFileSize } from "../../utils/mediaUtils";
import MediaStatsCard from "./MediaStatsCard";

export default function MediaLibraryStats({ records, status }) {
    const stats = useMemo(() => calculateMediaStatistics(records), [records]);
    const loading = status === "loading";
    const unavailable = status !== "ready";
    const cards = [
        { label: "Total Media", value: stats.total.toLocaleString(), description: "All saved media assets", icon: Layers, accent: "#AC781C", tint: "#FFF6DC" },
        { label: "Images", value: stats.images.toLocaleString(), description: `${mediaPercentage(stats.images, stats.total)} of total media`, icon: Image, accent: "#2563EB", tint: "#E8F0FF" },
        { label: "Videos", value: stats.videos.toLocaleString(), description: `${mediaPercentage(stats.videos, stats.total)} of total media`, icon: Video, accent: "#7C3AED", tint: "#F1EAFE" },
        { label: "Storage Used", value: formatFileSize(stats.bytes), description: "Total saved media file size", icon: HardDrive, accent: "#16834B", tint: "#E5F5EC" },
    ];
    return <Box role="region" aria-label="Media statistics" aria-busy={loading} sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", sm: "repeat(2,minmax(0,1fr))", lg: "repeat(4,minmax(0,1fr))" }, gap: 2 }}>
        {cards.map(card => <MediaStatsCard key={card.label} {...card} loading={loading} value={unavailable ? "—" : card.value} description={loading ? "Loading saved media…" : unavailable ? "Storage unavailable" : card.description} />)}
    </Box>;
}

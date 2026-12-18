/** Shared filename search and media-type filters. */
import { Box, Button, TextField } from "@mui/material";
export default function MediaLibraryToolbar({ search, onSearch, filter, onFilter }) {
    return <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mb: 2 }}>
        <TextField fullWidth size="small" label="Search by filename" value={search}
            onChange={event => onSearch(event.target.value)} />
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
            {[["all", "All Media"], ["image", "Images"], ["video", "Videos"]].map(([value, label]) => (
                <Button key={value} type="button" size="small" aria-pressed={filter === value}
                    variant={filter === value ? "contained" : "outlined"} onClick={() => onFilter(value)}>{label}</Button>
            ))}
        </Box>
    </Box>;
}

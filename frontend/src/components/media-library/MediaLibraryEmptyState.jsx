/** Distinguish an empty library from an empty search result. */
import { Box, Typography } from "@mui/material";
export default function MediaLibraryEmptyState({ empty }) {
    return <Box sx={{ py: 6, textAlign: "center" }}>
        <Typography fontWeight={600}>{empty ? "Your media library is empty" : "No matching media"}</Typography>
        <Typography variant="body2" color="text.secondary">{empty ? "Import images or videos to get started." : "Try another search or filter."}</Typography>
    </Box>;
}

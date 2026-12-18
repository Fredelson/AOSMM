/** Step 7.9: live caption usage, using the existing form limit. */
import { Box, Typography, LinearProgress } from "@mui/material";
import { useWatch } from "react-hook-form";
import { CONTENT_FORM_LIMITS } from "../../constants/contentForm";
import { colors } from "../../theme/colors";

export default function CaptionCharacterCounter({ control }) {
    // Observe manual edits and AI-applied captions without duplicate state.
    const caption = useWatch({ control, name: "caption" }) ?? "";
    const limit = CONTENT_FORM_LIMITS.CAPTION_MAX_LENGTH;
    // Match HTML maxlength and Zod string length (UTF-16 units).
    const count = caption.length;
    const remaining = Math.max(0, limit - count);
    const percent = count / limit * 100;
    const atLimit = count >= limit;
    const nearLimit = count >= Math.ceil(limit * 0.9);
    const accent = atLimit ? colors.status.error
        : nearLimit ? colors.status.warning : colors.brand.gold;
    const message = count > limit ? "Caption exceeds the character limit."
        : atLimit ? "Caption limit reached."
        : nearLimit ? "Approaching the caption limit." : "";

    return (
        <Box sx={{ mt: 1 }}>
            {/* Keep the helper and counter responsive on narrow screens. */}
            <Box sx={{ display: "flex", justifyContent: "space-between",
                alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                <Typography variant="caption" color="text.secondary">
                    Add relevant hashtags to your caption. (Optional)
                </Typography>
                <Typography variant="caption" sx={{ fontWeight: 600,
                    color: nearLimit ? accent : colors.text.secondary }}>
                    {count.toLocaleString()} / {limit.toLocaleString()}
                </Typography>
            </Box>
            {/* Clamp the visual bar, not the actual caption value. */}
            <LinearProgress variant="determinate" value={Math.min(100, percent)}
                aria-label="Caption character usage"
                sx={{ mt: 1, height: 5, borderRadius: 4,
                    bgcolor: colors.border.light,
                    "& .MuiLinearProgress-bar": { bgcolor: accent, borderRadius: 4 } }} />
            <Box sx={{ display: "flex", justifyContent: "space-between",
                flexWrap: "wrap", gap: 1, mt: 0.75 }}>
                <Typography variant="caption" color="text.secondary">
                    {remaining.toLocaleString()} characters remaining
                </Typography>
                <Typography variant="caption" color="text.secondary">
                    {percent.toFixed(1)}% used
                </Typography>
            </Box>
            {/* Announce threshold changes without announcing every keystroke. */}
            <Box role="status" aria-live="polite">
                {message && <Typography variant="caption" sx={{ color: accent }}>
                    {message}
                </Typography>}
            </Box>
        </Box>
    );
}

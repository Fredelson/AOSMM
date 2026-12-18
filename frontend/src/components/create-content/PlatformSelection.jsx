/**
 * AOSMM Platform Selection
 *
 * Wizard Step 2: Platforms
 *
 * Development Step 7.2:
 * - Platform selection layout foundation.
 * - Facebook, Instagram and TikTok cards.
 * - Responsive platform card layout.
 * - Centralized application colors.
 *
 * Actual platform selection and account
 * integration will be implemented in Step 7.11.
 *
 * Frontend only.
 */

import {
    Box,
    Paper,
    Typography,
    Divider,
    Checkbox,
    Alert,
    Button,
    Chip,
} from "@mui/material";

import useSettingsStore from "../../stores/useSettingsStore";
import { useController, useWatch } from "react-hook-form";
import { getPlatformError, validatePlatformSelection } from "../../utils/platformUtils";

// Social media platform icons.
import FacebookIcon from
    "@mui/icons-material/Facebook";

import InstagramIcon from
    "@mui/icons-material/Instagram";

import MusicNoteIcon from
    "@mui/icons-material/MusicNote";

// Official AOSMM color palette.
import { colors } from "../../theme/colors";

/**
 * Supported social media platforms.
 *
 * These are platform definitions only.
 * They do not represent connected accounts.
 */
const PLATFORMS = [
    {
        id: "facebook",
        name: "Facebook",
        description:
            "Create posts, stories and reels for Facebook.",
        icon: FacebookIcon,
        color: colors.social.facebook,
    },
    {
        id: "instagram",
        name: "Instagram",
        description:
            "Share photos, videos, stories and reels.",
        icon: InstagramIcon,
        color: colors.social.instagram,
    },
    {
        id: "tiktok",
        name: "TikTok",
        description:
            "Prepare short-form video content for TikTok.",
        icon: MusicNoteIcon,
        color: colors.social.tiktok,
    },
];

/**
 * Main platform selection component.
 */
export default function PlatformSelection({ control }) {
    // Keep selections in the existing wizard form, not local component state.
    const { field } = useController({ control, name: "platforms" });
    const contentType = useWatch({ control, name: "contentType" });
    const media = useWatch({ control, name: "media" }) ?? [];
    const selected = field.value ?? [];
    const eligible = PLATFORMS.filter(p => !getPlatformError(p.id, contentType, media)).map(p => p.id);
    const error = validatePlatformSelection(selected, contentType, media);
    // Preserve incompatible selections until the user explicitly removes them.
    const toggle = id => field.onChange(selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]);
    return (
        <Paper
            variant="outlined"
            sx={{
                borderRadius: "12px",
                borderColor: colors.border.light,
                bgcolor: colors.background.paper,
                overflow: "hidden",
            }}
        >

            {/* ==========================================
                SECTION 1: PANEL HEADER
                ========================================== */}

            <Box sx={{ p: 2.5 }}>

                <Typography
                    variant="h6"
                    sx={{
                        fontWeight: 700,
                        color: colors.brand.navy,
                    }}
                >
                    Select Platforms
                </Typography>

                <Typography
                    variant="body2"
                    sx={{
                        mt: 0.5,
                        color: colors.text.secondary,
                    }}
                >
                    Choose the social media platforms
                    where you want to publish your content.
                </Typography>

            </Box>

            <Divider />

            {/* ==========================================
                SECTION 2: PLATFORM CARDS
                ========================================== */}

            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,

                    p: {
                        xs: 2,
                        sm: 2.5,
                    },
                }}
            >

                <Typography
                    variant="subtitle2"
                    sx={{
                        fontWeight: 600,
                    }}
                >
                    Available Platforms
                </Typography>

                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                    <Button size="small" disabled={!eligible.length} onClick={() => field.onChange([...new Set([...selected, ...eligible])])}>Select All Eligible</Button>
                    <Button size="small" disabled={!selected.length} onClick={() => field.onChange([])}>Clear All</Button>
                </Box>
                {/* Render all supported platforms */}
                {PLATFORMS.map((platform) => (
                    <PlatformCard
                        key={platform.id}
                        platform={platform}
                        checked={selected.includes(platform.id)}
                        error={getPlatformError(platform.id, contentType, media)}
                        onToggle={() => toggle(platform.id)}
                    />
                ))}

                <Box sx={{ borderTop: "1px solid", borderColor: colors.border.light, pt: 2 }}>
                    <Typography variant="subtitle2">Selection Summary — {selected.length} of 3 selected</Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
                        {PLATFORMS.filter(p => selected.includes(p.id)).map(p => <Chip key={p.id} label={p.name} onDelete={() => toggle(p.id)} />)}
                    </Box>
                </Box>
                {error && <Alert severity={selected.length ? "warning" : "info"}>{error}</Alert>}
                <Alert severity="info" variant="outlined">Select channels for local planning. Saved identifiers are not authenticated; no publishing occurs.</Alert>

            </Box>

        </Paper>
    );
}

/**
 * Reusable platform card.
 *
 * Displays the platform icon, name,
 * description and selection placeholder.
 */
function PlatformCard({ platform, checked, error, onToggle }) {
    const accountName = useSettingsStore(s => s.values[platform.id]);

    // Get the icon assigned to this platform.
    const PlatformIcon = platform.icon;

    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",

                width: "100%",
                boxSizing: "border-box",

                gap: 2,
                p: 2,

                border: "1px solid",
                borderColor: checked ? colors.brand.gold : colors.border.light,
                borderRadius: "10px",

                bgcolor: colors.background.paper,
            }}
        >

            {/* Platform icon container */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",

                    width: 48,
                    height: 48,
                    flexShrink: 0,

                    borderRadius: "10px",

                    bgcolor: `${platform.color}10`,
                }}
            >

                <PlatformIcon
                    sx={{
                        fontSize: 28,
                        color: platform.color,
                    }}
                />

            </Box>

            {/* Platform name and description */}
            <Box
                sx={{
                    flex: 1,
                    minWidth: 0,
                }}
            >

                <Typography
                    variant="subtitle1"
                    sx={{
                        fontWeight: 700,
                        color: colors.brand.navy,
                    }}
                >
                    {platform.name}
                </Typography>

                <Typography
                    variant="caption"
                    sx={{
                        display: "block",
                        mt: 0.5,
                        color: colors.text.secondary,
                        lineHeight: 1.6,
                    }}
                >
                    {platform.description}
                </Typography>
                <Typography variant="caption" sx={{ display: "block", mt: 0.5 }}>
                    {accountName || "No identifier saved"} · Not authenticated
                </Typography>
                {error && <Typography variant="caption" sx={{ display: "block", color: colors.status.error }}>{error}</Typography>}

            </Box>

            {/* Future platform selection control */}
            <Checkbox
                checked={checked}
                disabled={Boolean(error) && !checked}
                onChange={onToggle}
                slotProps={{
                    input: {
                        "aria-label":
                            `Select ${platform.name}`,
                    },
                }}
                sx={{
                    flexShrink: 0,
                    p: 0.5,
                    "&.Mui-checked": { color: colors.brand.goldDark },
                }}
            />

        </Box>
    );
}

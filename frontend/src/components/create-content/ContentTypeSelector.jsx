/**
 * AOSMM Content Type Selector
 *
 * Development Step 7.3:
 * - Interactive content type cards.
 * - Single content type selection.
 * - Dynamic selected card styling.
 * - Keyboard accessibility.
 * - Original responsive layout.
 *
 * Selection state is managed by CreateContentPage.
 */

// Material UI components.
import {
    Box,
    Typography,
    ButtonBase,
} from "@mui/material";

// Existing verified Material UI icons.
import ArticleOutlinedIcon from
    "@mui/icons-material/ArticleOutlined";

import AutoStoriesOutlinedIcon from
    "@mui/icons-material/AutoStoriesOutlined";

import MovieOutlinedIcon from
    "@mui/icons-material/MovieOutlined";

// Official application colors.
import { colors } from "../../theme/colors";

// Centralized content type definitions.
import {
    CONTENT_TYPES,
    CONTENT_TYPE_OPTIONS,
    DEFAULT_CONTENT_TYPE,
} from "../../constants/contentTypes";

/**
 * Assign the original icons to each content type.
 */
const CONTENT_TYPE_ICONS = {
    [CONTENT_TYPES.POST]: ArticleOutlinedIcon,
    [CONTENT_TYPES.STORY]: AutoStoriesOutlinedIcon,
    [CONTENT_TYPES.REEL]: MovieOutlinedIcon,
};

/**
 * Main content type selector.
 *
 * value:
 * Currently selected content type.
 *
 * onChange:
 * Callback used to update the parent state.
 */
export default function ContentTypeSelector({
    value = DEFAULT_CONTENT_TYPE,
    onChange,
}) {
    return (
        <Box>

            {/* Content type section heading */}
            <Typography
                id="content-type-label"
                variant="subtitle2"
                sx={{
                    fontWeight: 600,
                    mb: 1.5,
                }}
            >
                Content Type
            </Typography>

            {value === CONTENT_TYPES.STORY && <Typography variant="body2" color="text.secondary" sx={{mb:1.5}}>
                Automatic Facebook Page / Instagram Stories: one JPG or PNG up to 4 MiB, or one compatible MP4 up to 20 MiB. Leave captions blank and place promotional text in the artwork itself.
            </Typography>}
            {value === CONTENT_TYPES.REEL && <Typography variant="body2" color="text.secondary" sx={{mb:1.5}}>
                Automatic Facebook / Instagram Reels: one vertical 9:16 H.264 MP4, 4–60 seconds, up to 20 MiB. Optional AAC audio. The original video must meet the publishing profile.
            </Typography>}

            {/* Original responsive card layout */}
            <Box
                role="group"
                aria-labelledby="content-type-label"
                sx={{
                    display: "grid",

                    gridTemplateColumns: {
                        xs: "1fr",
                        sm: "repeat(3, minmax(0, 1fr))",
                    },

                    gap: 1.5,
                }}
            >

                {/* Render all supported content types */}
                {CONTENT_TYPE_OPTIONS.map((type) => {

                    // Retrieve the original icon.
                    const TypeIcon =
                        CONTENT_TYPE_ICONS[type.id];

                    // Determine the selected card.
                    const isSelected =
                        value === type.id;

                    return (
                        <ButtonBase
                            key={type.id}

                            // Prevent accidental form submission.
                            type="button"

                            // Accessible selection state.
                            aria-pressed={isSelected}

                            // Update centralized parent state.
                            onClick={() =>
                                onChange?.(type.id)
                            }

                            disableRipple

                            sx={{
                                display: "flex",

                                // Retain original mobile layout.
                                flexDirection: {
                                    xs: "row",
                                    sm: "column",
                                },

                                alignItems: "center",
                                justifyContent: "center",

                                width: "100%",
                                minWidth: 0,

                                gap: 1,
                                p: 1.5,
                                minHeight: 76,

                                border: "1px solid",

                                // Dynamic selected border.
                                borderColor: isSelected
                                    ? colors.brand.gold
                                    : colors.border.light,

                                borderRadius: "10px",

                                // Dynamic selected background.
                                bgcolor: isSelected
                                    ? `${colors.brand.gold}12`
                                    : colors.background.paper,

                                color: colors.text.primary,

                                cursor: "pointer",

                                // Smooth visual transitions.
                                transition:
                                    "background-color 180ms ease, " +
                                    "border-color 180ms ease",

                                // Hover feedback.
                                "&:hover": {
                                    borderColor:
                                        colors.brand.gold,

                                    bgcolor: isSelected
                                        ? `${colors.brand.gold}18`
                                        : colors.background.hover,
                                },

                                // Keyboard focus indicator.
                                "&.Mui-focusVisible": {
                                    outline:
                                        `2px solid ${colors.brand.goldDark}`,

                                    outlineOffset: 2,
                                },
                            }}
                        >

                            {/* Content type icon */}
                            <TypeIcon
                                sx={{
                                    fontSize: 25,

                                    color: isSelected
                                        ? colors.brand.goldDark
                                        : colors.text.secondary,
                                }}
                            />

                            {/* Content type label */}
                            <Typography
                                variant="body2"
                                sx={{
                                    textAlign: "center",

                                    fontWeight: isSelected
                                        ? 600
                                        : 500,
                                }}
                            >
                                {type.label}
                            </Typography>

                        </ButtonBase>
                    );
                })}

            </Box>

        </Box>
    );
}
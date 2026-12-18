/**
 * AOSMM Schedule Content
 *
 * Wizard Step 3: Schedule
 *
 * Development Step 7.2:
 * - Publishing schedule foundation.
 * - Date and time placeholders.
 * - Timezone information.
 * - Approval workflow information.
 *
 * Actual scheduling:
 * Step 7.12.
 *
 * Draft and approval workflow:
 * Step 7.13.
 *
 * Frontend only.
 */

import { useEffect, useState } from "react";
import { useController, useWatch } from "react-hook-form";
import { dubaiToday, validateSchedule } from "../../utils/scheduleUtils";
import { getContentTypeLabel } from "../../constants/contentTypes";

import {
    Box,
    Paper,
    Typography,
    Divider,
    TextField,
    Alert,
    Radio,
} from "@mui/material";

// Material UI icons.
import CalendarMonthOutlinedIcon from
    "@mui/icons-material/CalendarMonthOutlined";

import AccessTimeOutlinedIcon from
    "@mui/icons-material/AccessTimeOutlined";

import ShieldOutlinedIcon from
    "@mui/icons-material/ShieldOutlined";

// Official application colors.
import { colors } from "../../theme/colors";

/**
 * Main scheduling component.
 */
export default function ScheduleContent({ control }) {
    // Store all selections in the existing wizard form, not local UI state.
    const { field: mode } = useController({ control, name: "scheduleMode" });
    const { field: date } = useController({ control, name: "scheduleDate" });
    const { field: time } = useController({ control, name: "scheduleTime" });
    const values = useWatch({ control });
    // Refresh validation as time passes, even without editing the fields.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);
    const error = validateSchedule(values, now);
    const later = mode.value === "later";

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
                    Schedule Content
                </Typography>

                <Typography
                    variant="body2"
                    sx={{
                        mt: 0.5,
                        color: colors.text.secondary,
                    }}
                >
                    Prepare your publishing schedule
                    and review the approval requirements.
                </Typography>

            </Box>

            <Divider />

            {/* ==========================================
                MAIN SCHEDULING WORKSPACE
                ========================================== */}

            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 3,

                    p: {
                        xs: 2,
                        sm: 2.5,
                    },
                }}
            >

                {/* ======================================
                    SECTION 2: PUBLISHING OPTIONS
                    ====================================== */}

                <Box>

                    <Typography
                        variant="subtitle2"
                        sx={{
                            fontWeight: 600,
                            mb: 1.5,
                        }}
                    >
                        Publishing Options
                    </Typography>

                    <Box
                        sx={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 1.5,
                        }}
                    >

                        {/* Default visual scheduling option */}
                        <ScheduleOption
                            icon={CalendarMonthOutlinedIcon}
                            title="Schedule for Later"
                            description={
                                "Choose a preferred publishing date and time."
                            }
                            selected={later}
                            onSelect={() => mode.onChange("later")}
                        />

                        {/* Publish after manual approval */}
                        <ScheduleOption
                            icon={AccessTimeOutlinedIcon}
                            title="Publish After Approval"
                            description={
                                "Prepare content for publishing after approval."
                            }
                            selected={!later}
                            onSelect={() => mode.onChange("afterApproval")}
                        />

                    </Box>

                </Box>

                {/* ======================================
                    SECTION 3: DATE AND TIME
                    ====================================== */}

                <Box>

                    <Typography
                        variant="subtitle2"
                        sx={{
                            fontWeight: 600,
                            mb: 1.5,
                        }}
                    >
                        Publishing Date and Time
                    </Typography>

                    <Box
                        sx={{
                            display: "grid",

                            gridTemplateColumns: {
                                xs: "1fr",
                                sm: "repeat(2, minmax(0, 1fr))",
                            },

                            gap: 2,
                        }}
                    >

                        {/* Future date selection */}
                        <TextField
                            fullWidth
                            disabled={!later}
                            name={date.name}
                            value={date.value}
                            onChange={date.onChange}
                            onBlur={date.onBlur}
                            inputRef={date.ref}
                            error={later && error?.field === "scheduleDate"}
                            helperText={later && error?.field === "scheduleDate" ? error.message : " "}
                            type="date"
                            label="Publishing Date"

                            slotProps={{
                                htmlInput: { min: dubaiToday(now) },
                                inputLabel: {
                                    shrink: true,
                                },
                            }}

                            sx={{
                                "& .MuiOutlinedInput-root": {
                                    borderRadius: "8px",
                                },
                            }}
                        />

                        {/* Future time selection */}
                        <TextField
                            fullWidth
                            disabled={!later}
                            name={time.name}
                            value={time.value}
                            onChange={time.onChange}
                            onBlur={time.onBlur}
                            inputRef={time.ref}
                            error={later && error?.field === "scheduleTime"}
                            helperText={later && error?.field === "scheduleTime" ? error.message : " "}
                            type="time"
                            label="Publishing Time"

                            slotProps={{
                                inputLabel: {
                                    shrink: true,
                                },
                            }}

                            sx={{
                                "& .MuiOutlinedInput-root": {
                                    borderRadius: "8px",
                                },
                            }}
                        />

                    </Box>

                    {/* Default timezone for Dubai operations */}
                    <Typography
                        variant="caption"
                        sx={{
                            display: "block",
                            color: colors.text.secondary,
                            mt: 1,
                        }}
                    >
                        Timezone: Asia/Dubai (UTC+04:00)
                    </Typography>

                </Box>

                <Divider />

                {/* ======================================
                    SECTION 4: APPROVAL REQUIREMENT
                    ====================================== */}

                <Box
                    sx={{
                        display: "flex",
                        alignItems: "flex-start",

                        gap: 1.5,
                        p: 2,

                        border: "1px solid",
                        borderColor: colors.brand.goldLight,
                        borderRadius: "10px",

                        bgcolor: `${colors.brand.gold}10`,
                    }}
                >

                    {/* Approval icon */}
                    <ShieldOutlinedIcon
                        sx={{
                            fontSize: 28,
                            color: colors.brand.goldDark,
                            flexShrink: 0,
                        }}
                    />

                    {/* Approval workflow information */}
                    <Box sx={{ flex: 1 }}>

                        <Typography
                            variant="subtitle2"
                            sx={{
                                fontWeight: 700,
                                color: colors.brand.navy,
                            }}
                        >
                            Manual Approval Required
                        </Typography>

                        <Typography
                            variant="body2"
                            sx={{
                                color: colors.text.secondary,
                                mt: 0.5,
                                lineHeight: 1.7,
                            }}
                        >
                            All content must be reviewed
                            and approved before publishing
                            to any social media platform.
                        </Typography>

                    </Box>

                </Box>

                {/* Live summary uses the same form as the editor and platform cards. */}
                <Box sx={{ border: "1px solid", borderColor: colors.border.light, borderRadius: "10px", p: 2, overflowWrap: "anywhere" }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Publishing Summary</Typography>
                    <Typography variant="body2">Title: {values.title || "Untitled"}</Typography>
                    <Typography variant="body2">Type: {getContentTypeLabel(values.contentType)}</Typography>
                    <Typography variant="body2">Platforms: {(values.platforms || []).map(id => id === "tiktok" ? "TikTok" : id.charAt(0).toUpperCase() + id.slice(1)).join(", ") || "None"}</Typography>
                    <Typography variant="body2">Media: {values.media?.length || 0} file(s)</Typography>
                    <Typography variant="body2">{later ? `${date.value || "Select date"} · ${time.value || "Select time"} (Dubai time)` : "Publish after approval"}</Typography>
                </Box>
                {/* Scheduling is validated locally; submission arrives in Step 7.13. */}
                <Alert
                    severity="info"
                    variant="outlined"
                    sx={{
                        borderRadius: "8px",
                    }}
                >
                    {error ? "Complete a valid publishing schedule." : "Schedule is valid. Review your content before submitting for approval."}
                </Alert>

            </Box>

        </Paper>
    );
}

/**
 * Reusable publishing option card.
 *
 * Selection is visual only during Step 7.2.
 */
function ScheduleOption({
    icon: Icon,
    title,
    description,
    selected,
    onSelect,
}) {
    return (
        <Box
            sx={{
                display: "flex",
                alignItems: "center",

                gap: 1.5,
                p: 2,

                border: "1px solid",

                borderColor: selected
                    ? colors.brand.gold
                    : colors.border.light,

                borderRadius: "10px",

                bgcolor: selected
                    ? `${colors.brand.gold}10`
                    : colors.background.paper,
            }}
        >

            {/* Publishing option icon */}
            <Icon
                sx={{
                    fontSize: 28,

                    color: selected
                        ? colors.brand.goldDark
                        : colors.text.secondary,

                    flexShrink: 0,
                }}
            />

            {/* Publishing option information */}
            <Box
                sx={{
                    flex: 1,
                    minWidth: 0,
                }}
            >

                <Typography
                    variant="subtitle2"
                    sx={{
                        fontWeight: 600,
                        color: colors.brand.navy,
                    }}
                >
                    {title}
                </Typography>

                <Typography
                    variant="caption"
                    sx={{
                        display: "block",
                        color: colors.text.secondary,
                        mt: 0.5,
                    }}
                >
                    {description}
                </Typography>

            </Box>

            {/* Future publishing option selection */}
            <Radio
                checked={selected}
                name="scheduleMode"
                onChange={onSelect}
                slotProps={{
                    input: {
                        "aria-label": title,
                    },
                }}
                sx={{
                    flexShrink: 0,
                    p: 0.5,
                }}
            />

        </Box>
    );
}

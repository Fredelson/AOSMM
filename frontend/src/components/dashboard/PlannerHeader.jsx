/**
 * AOSMM Planner Header
 *
 * Provides:
 * - Previous period navigation
 * - Next period navigation
 * - Return to today
 * - Week and month view switching
 */

import {
    Box,
    Button,
    IconButton,
    Stack,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from "@mui/material";

import {
    ChevronLeft,
    ChevronRight,
} from "lucide-react";

import {
    formatWeekRange,
} from "../../utils/dateUtils";

/**
 * Planner navigation toolbar.
 */
function PlannerHeader({
    currentDate,
    view,
    onPrevious,
    onNext,
    onToday,
    onViewChange,
}) {
    // Display the correct date label
    const dateLabel =
        view === "week"
            ? formatWeekRange(currentDate)
            : currentDate.format("MMMM YYYY");

    /**
     * Prevent the selected view from
     * becoming null when clicked again.
     */
    const handleViewChange = (_, newView) => {
        if (newView) {
            onViewChange(newView);
        }
    };

    return (
        <Stack
            direction="row"

            useFlexGap

            sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, 
                pb: 1.25,
                mb: 1.25,

                borderBottom: "1px solid #E8EAED",
            }}
        >
            {/* Date navigation controls */}
            <Stack
                direction="row"
                useFlexGap sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.75 }}> 
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",

                        border: "1px solid #E2E8F0",
                        borderRadius: "10px",

                        backgroundColor: "#FFFFFF",
                    }}
                >
                    {/* Previous week or month */}
                    <Tooltip title="Previous period">
                        <IconButton
                            size="small"
                            onClick={onPrevious}
                            aria-label="Previous period"
                        >
                            <ChevronLeft size={18} />
                        </IconButton>
                    </Tooltip>

                    {/* Current date range */}
                    <Typography
                        sx={{
                            px: 1,

                            fontSize: "0.8rem",

                            fontWeight: 600,

                            textAlign: "center",

                            color: "#101828",
                        }}
                    >
                        {dateLabel}
                    </Typography>

                    {/* Next week or month */}
                    <Tooltip title="Next period">
                        <IconButton
                            size="small"
                            onClick={onNext}
                            aria-label="Next period"
                        >
                            <ChevronRight size={18} />
                        </IconButton>
                    </Tooltip>
                </Box>

                {/* Return to the current date */}
                <Button
                    size="small"
                    variant="text"
                    onClick={onToday}

                    sx={{
                        color: "#A87920",
                        fontWeight: 600,
                        textTransform: "none",
                        minWidth: "auto",
                        px: 1,
                        py: 0.75,
                    }}
                >
                    Today
                </Button>
            </Stack>

            {/* Week and month selection */}
            <ToggleButtonGroup
                value={view}

                exclusive

                size="small"

                onChange={handleViewChange}

                aria-label="Planner view"

                sx={{
                    gap: 0.5,

                    "& .MuiToggleButton-root": {
                        px: 1.75,
                        py: 0.65,

                        border: "1px solid #E2E8F0",

                        borderRadius: "9px !important",

                        textTransform: "none",

                        fontSize: "0.8rem",

                        fontWeight: 600,

                        color: "#101828",

                        backgroundColor: "#FFFFFF",
                    },

                    "& .MuiToggleButton-root.Mui-selected": {
                        color: "#FFFFFF",

                        borderColor: "#B98A2D",

                        background:
                            "linear-gradient(" +
                            "135deg, #D8AC4D, #A87920)",
                    },

                    "& .MuiToggleButton-root.Mui-selected:hover": {
                        backgroundColor: "#A87920",
                    },
                }}
            >
                <ToggleButton value="week">
                    Week
                </ToggleButton>

                <ToggleButton value="month">
                    Month
                </ToggleButton>
            </ToggleButtonGroup>
        </Stack>
    );
}

export default PlannerHeader;

/**
 * AOSMM Content Action Bar
 *
 * Reusable content wizard navigation.
 *
 * Development Step 7.2:
 * - Functional Back button.
 * - Functional Next Step button.
 * - First-step navigation protection.
 * - Last-step navigation protection.
 * - Finish button foundation.
 *
 * Retains Step 7.1 alignment corrections
 * and centralized application colors.
 */

import {
    Paper,
    Box,
    Button,
} from "@mui/material";

// Material UI icons.
import SaveOutlinedIcon from
    "@mui/icons-material/SaveOutlined";

import ArrowBackIcon from
    "@mui/icons-material/ArrowBack";

import ArrowForwardIcon from
    "@mui/icons-material/ArrowForward";

// Outlined check circle icon for the Finish button.
import CheckCircleOutlineIcon from
    "@mui/icons-material/CheckCircleOutlined";

// Official application colors.
import { colors } from "../../theme/colors";

/**
 * Main wizard action bar.
 */
export default function ContentActionBar({
    activeStep = 0,
    totalSteps = 3,
    onBack,
    onNext,
    onSaveDraft,
    onFinish,
    canProceed = false,
    canFinish = false,
}) {

    /**
     * Determine whether the user is currently
     * on the first or final wizard step.
     */
    const isFirstStep = activeStep === 0;

    const isLastStep =
        activeStep === totalSteps - 1;

    return (
        <Paper
            variant="outlined"
            sx={{
                width: "100%",
                boxSizing: "border-box",

                borderRadius: "12px",
                borderColor: colors.border.light,
                bgcolor: colors.background.paper,

                p: {
                    xs: 2,
                    sm: 2.5,
                },
            }}
        >

            {/* ==========================================
                RESPONSIVE ACTION BAR
                ========================================== */}

            <Box
                sx={{
                    display: "flex",

                    flexDirection: {
                        xs: "column",
                        sm: "row",
                    },

                    alignItems: {
                        xs: "stretch",
                        sm: "center",
                    },

                    justifyContent: "space-between",

                    width: "100%",
                    gap: 2,
                }}
            >

                {/* ======================================
                    LEFT SIDE: SAVE AS DRAFT
                    ====================================== */}

                <Button
                    variant="outlined"
                    startIcon={<SaveOutlinedIcon />}

                    // Enabled when a draft handler exists.
                    onClick={onSaveDraft}
                    disabled={!onSaveDraft}

                    sx={{
                        borderRadius: "8px",
                        textTransform: "none",
                        fontWeight: 600,

                        px: 2.5,
                        py: 1,
                    }}
                >
                    Save as Draft
                </Button>

                {/* ======================================
                    RIGHT SIDE: WIZARD NAVIGATION
                    ====================================== */}

                <Box
                    sx={{
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",

                        justifyContent: {
                            xs: "stretch",
                            sm: "flex-end",
                        },

                        gap: 1.5,

                        ml: {
                            xs: 0,
                            sm: "auto",
                        },
                    }}
                >

                    {/* ==================================
                        BACK BUTTON
                        ================================== */}

                    <Button
                        variant="outlined"
                        startIcon={<ArrowBackIcon />}

                        onClick={onBack}

                        // Prevent navigation before step 1.
                        disabled={
                            isFirstStep || !onBack
                        }

                        sx={{
                            flex: {
                                xs: 1,
                                sm: "initial",
                            },

                            borderRadius: "8px",
                            textTransform: "none",

                            px: 2.5,
                            py: 1,
                        }}
                    >
                        Back
                    </Button>

                    {/* ==================================
                        NEXT STEP / FINISH BUTTON

                        Content and Platforms:
                        Display Next Step.

                        Schedule:
                        Display Finish.
                        ================================== */}

                    <Button
                        variant="contained"

                        endIcon={
                            isLastStep
                                ? <CheckCircleOutlineIcon />
                                : <ArrowForwardIcon />
                        }

                        // Use the appropriate action
                        // for the current wizard step.
                        onClick={
                            isLastStep
                                ? onFinish
                                : onNext
                        }

                        // Prevent unavailable actions.
                        disabled={
                            isLastStep
                                ? !canFinish || !onFinish
                                : !canProceed || !onNext
                        }

                        disableElevation

                        sx={{
                            flex: {
                                xs: 1,
                                sm: "initial",
                            },

                            borderRadius: "8px",

                            bgcolor: colors.brand.gold,
                            color: colors.brand.navy,

                            textTransform: "none",
                            fontWeight: 700,

                            px: 3,
                            py: 1,

                            "&:hover": {
                                bgcolor: colors.brand.goldDark,
                            },

                            "&.Mui-disabled": {
                                bgcolor:
                                    `${colors.brand.gold}40`,

                                color: colors.text.disabled,
                            },
                        }}
                    >
                        {isLastStep
                            ? "Review & Submit"
                            : "Next Step"}
                    </Button>

                </Box>

            </Box>

        </Paper>
    );
}

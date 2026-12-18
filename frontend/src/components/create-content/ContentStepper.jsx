/**
 * AOSMM Content Stepper
 *
 * Displays the three-step content creation wizard.
 *
 * Step 7.1 corrections:
 * - Centralized brand colors.
 * - Explicit border radius.
 * - Improved spacing.
 * - Responsive step indicators.
 */

import {
    Paper,
    Stepper,
    Step,
    StepLabel,
} from "@mui/material";

// Import the official application color palette.
import { colors } from "../../theme/colors";

// Available wizard steps.
const CONTENT_STEPS = [
    "Content",
    "Platforms",
    "Schedule",
];

/**
 * Content creation wizard step indicator.
 */
export default function ContentStepper({
    activeStep = 0,
}) {
    return (
        <Paper
            variant="outlined"
            sx={{
                // Explicit pixel radius prevents theme multiplication.
                borderRadius: "12px",

                borderColor: colors.border.light,
                bgcolor: colors.background.paper,

                // Compact responsive spacing.
                px: {
                    xs: 1,
                    sm: 3,
                },

                py: {
                    xs: 2,
                    md: 2.5,
                },
            }}
        >
            {/* Three-step wizard */}
            <Stepper
                activeStep={activeStep}
                alternativeLabel
                sx={{
                    width: "100%",

                    // Default step icon.
                    "& .MuiStepIcon-root": {
                        fontSize: 30,
                        color: colors.border.dark,
                    },

                    // Active step.
                    "& .MuiStepIcon-root.Mui-active": {
                        color: colors.brand.gold,
                    },

                    // Completed step.
                    "& .MuiStepIcon-root.Mui-completed": {
                        color: colors.brand.gold,
                    },

                    // Step number.
                    "& .MuiStepIcon-text": {
                        fill: colors.brand.navy,
                        fontWeight: 700,
                    },

                    // Default step label.
                    "& .MuiStepLabel-label": {
                        fontSize: {
                            xs: "0.75rem",
                            sm: "0.875rem",
                        },

                        fontWeight: 500,
                        color: colors.text.secondary,
                        mt: 1,
                    },

                    // Active step label.
                    "& .MuiStepLabel-label.Mui-active": {
                        fontWeight: 700,
                        color: colors.brand.navy,
                    },

                    // Connector alignment.
                    "& .MuiStepConnector-root": {
                        top: 15,
                    },

                    // Connector line.
                    "& .MuiStepConnector-line": {
                        borderColor: colors.border.light,
                        borderTopWidth: 2,
                    },

                    // Completed connector.
                    "& .MuiStepConnector-root.Mui-completed .MuiStepConnector-line":
                    {
                        borderColor: colors.brand.gold,
                    },
                }}
            >
                {CONTENT_STEPS.map((step) => (
                    <Step key={step}>
                        <StepLabel>
                            {step}
                        </StepLabel>
                    </Step>
                ))}
            </Stepper>
        </Paper>
    );
}
/**
 * AOSMM Main Application Theme
 *
 * Combines the centralized design configurations
 * into one reusable Material UI theme.
 */

import { createTheme } from "@mui/material/styles";

import { colors } from "./colors";
import { typography } from "./typography";
import { components } from "./components";

// Create the global application theme
const theme = createTheme({
    palette: {
        mode: "light",

        // Primary brand color
        primary: {
            main: colors.brand.gold,
            light: colors.brand.goldLight,
            dark: colors.brand.goldDark,
            contrastText: colors.brand.navy,
        },

        // Secondary brand color
        secondary: {
            main: colors.brand.navy,
            light: colors.brand.navyLight,
            dark: colors.brand.navyDark,
            contrastText: colors.text.white,
        },

        // Application background
        background: {
            default: colors.background.default,
            paper: colors.background.paper,
        },

        // Application text
        text: {
            primary: colors.text.primary,
            secondary: colors.text.secondary,
            disabled: colors.text.disabled,
        },

        // Feedback colors
        success: {
            main: colors.status.success,
        },

        warning: {
            main: colors.status.warning,
        },

        error: {
            main: colors.status.error,
        },

        info: {
            main: colors.status.info,
        },

        divider: colors.border.light,
    },

    // Global typography
    typography,

    // Global component styles
    components,

    // Default component border radius
    shape: {
        borderRadius: 12,
    },

    // Base spacing unit
    spacing: 8,

    // Responsive screen breakpoints
    breakpoints: {
        values: {
            xs: 0,
            sm: 600,
            md: 900,
            lg: 1200,
            xl: 1536,
        },
    },
});

export default theme;
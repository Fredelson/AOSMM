/**
 * AOSMM Typography Configuration
 *
 * Provides consistent font sizes and weights
 * throughout the application.
 */

export const typography = {
    // Global font family
    fontFamily: '"Inter", Arial, sans-serif',

    // Font weights
    fontWeightLight: 300,
    fontWeightRegular: 400,
    fontWeightMedium: 500,
    fontWeightBold: 700,

    // Main headings
    h1: {
        fontSize: "2rem",
        fontWeight: 700,
        lineHeight: 1.3,
    },

    h2: {
        fontSize: "1.75rem",
        fontWeight: 700,
    },

    h3: {
        fontSize: "1.5rem",
        fontWeight: 600,
    },

    h4: {
        fontSize: "1.25rem",
        fontWeight: 600,
    },

    h5: {
        fontSize: "1.125rem",
        fontWeight: 600,
    },

    h6: {
        fontSize: "1rem",
        fontWeight: 600,
    },

    // Standard application text
    body1: {
        fontSize: "0.875rem",
        lineHeight: 1.6,
    },

    body2: {
        fontSize: "0.8125rem",
        lineHeight: 1.5,
    },

    // Section subtitles
    subtitle1: {
        fontSize: "0.9375rem",
        fontWeight: 600,
    },

    subtitle2: {
        fontSize: "0.8125rem",
        fontWeight: 500,
    },

    // Small supporting text
    caption: {
        fontSize: "0.75rem",
    },

    // Button text
    button: {
        fontSize: "0.875rem",
        fontWeight: 600,
        textTransform: "none",
    },
};
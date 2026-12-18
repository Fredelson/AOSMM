/**
 * AOSMM Global Material UI Component Overrides
 *
 * Ensures consistent component styling across
 * every page of the application.
 */

import { colors } from "./colors";

export const components = {
    // Global browser and body styles
    MuiCssBaseline: {
        styleOverrides: {
            body: {
                backgroundColor: colors.background.default,
                color: colors.text.primary,
            },
        },
    },

    // Global button styles
    MuiButton: {
        defaultProps: {
            disableElevation: true,
        },

        styleOverrides: {
            root: {
                borderRadius: 8,
                padding: "10px 18px",
                textTransform: "none",
                fontWeight: 600,
            },

            containedPrimary: {
                backgroundColor: colors.brand.gold,
                color: colors.brand.navy,

                "&:hover": {
                    backgroundColor: colors.brand.goldDark,
                },
            },

            outlinedPrimary: {
                borderColor: colors.brand.goldDark,
                color: colors.brand.navy,

                "&:hover": {
                    backgroundColor: "#D4AF3710",
                    borderColor: colors.brand.goldDark,
                },
            },
        },
    },

    // Global card styles
    MuiCard: {
        styleOverrides: {
            root: {
                borderRadius: 12,
                border: `1px solid ${colors.border.light}`,
                boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
                backgroundImage: "none",
            },
        },
    },

    // Global paper styles
    MuiPaper: {
        styleOverrides: {
            root: {
                backgroundImage: "none",
            },
        },
    },

    // Global text field settings
    MuiTextField: {
        defaultProps: {
            size: "small",
            variant: "outlined",
        },
    },

    // Global outlined input styles
    MuiOutlinedInput: {
        styleOverrides: {
            root: {
                borderRadius: 8,

                "& .MuiOutlinedInput-notchedOutline": {
                    borderColor: colors.border.dark,
                },

                "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                    borderColor: colors.brand.goldDark,
                },
            },
        },
    },

    // Global dialog styles
    MuiDialog: {
        styleOverrides: {
            paper: {
                borderRadius: 16,
            },
        },
    },

    // Global status chip styles
    MuiChip: {
        styleOverrides: {
            root: {
                borderRadius: 6,
                fontWeight: 500,
            },
        },
    },

    // Global table styles
    MuiTableCell: {
        styleOverrides: {
            root: {
                borderBottom: `1px solid ${colors.border.light}`,
                padding: "14px 16px",
            },

            head: {
                fontWeight: 600,
                backgroundColor: colors.background.default,
                color: colors.text.secondary,
            },
        },
    },

    // Global divider styles
    MuiDivider: {
        styleOverrides: {
            root: {
                borderColor: colors.border.light,
            },
        },
    },

    // Global tooltip styles
    MuiTooltip: {
        styleOverrides: {
            tooltip: {
                backgroundColor: colors.brand.navy,
                fontSize: "0.75rem",
                borderRadius: 6,
            },
        },
    },
};
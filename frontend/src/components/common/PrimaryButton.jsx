
/**
 * AOSMM Primary Button
 *
 * Reusable gold gradient action button.
 * Maintains consistent branding across all pages.
 */

import { Button } from "@mui/material";

function PrimaryButton({
    children,
    startIcon,
    sx,
    ...props
}) {
    return (
        <Button
            {...props}
            variant="contained"
            startIcon={startIcon}
            sx={[
                {
                    minHeight: 44,
                    px: 2.5,
                    py: 1.2,
                    borderRadius: "10px",

                    // Gold gradient from approved design
                    background:
                        "linear-gradient(180deg, #D9AA49 0%, #AC781C 100%)",

                    color: "#FFFFFF",
                    fontWeight: 600,
                    whiteSpace: "nowrap",

                    boxShadow:
                        "0 3px 8px rgba(172,120,28,0.18)",

                    // Button hover effect
                    "&:hover": {
                        background:
                            "linear-gradient(180deg, #C99A3A 0%, #996A16 100%)",
                    },

                    // Disabled button styling
                    "&.Mui-disabled": {
                        background: "#E2E8F0",
                        color: "#94A3B8",
                        boxShadow: "none",
                    },
                },

                // Allow custom styles when reused
                ...(Array.isArray(sx) ? sx : [sx]),
            ]}
        >
            {children}
        </Button>
    );
}

export default PrimaryButton;

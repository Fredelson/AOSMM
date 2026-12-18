/**
 * AOSMM Page Placeholder
 *
 * Temporary content displayed while individual
 * application modules are being developed.
 *
 * Page headings are now handled by Header.jsx.
 */

import {
    Box,
    Card,
    CardContent,
    Stack,
    Typography,
} from "@mui/material";

import { Construction } from "lucide-react";

function PagePlaceholder({ title }) {
    return (
        <Card>
            <CardContent
                sx={{
                    minHeight: 320,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                }}
            >
                <Stack
                    spacing={2}
                 sx={{ alignItems: "center", textAlign: "center" }}> 
                    {/* Temporary construction icon */}
                    <Box sx={{ color: "primary.dark" }}>
                        <Construction
                            size={48}
                            strokeWidth={1.5}
                        />
                    </Box>

                    {/* Module name */}
                    <Typography variant="h5">
                        {title}
                    </Typography>

                    {/* Development status */}
                    <Typography color="text.secondary">
                        This module will be implemented
                        in the upcoming development steps.
                    </Typography>
                </Stack>
            </CardContent>
        </Card>
    );
}

export default PagePlaceholder;

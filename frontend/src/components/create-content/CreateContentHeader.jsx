/**
 * AOSMM Create Content Header
 *
 * Displays the main page heading and description.
 *
 * Design:
 * - Clean SaaS typography
 * - Responsive heading
 * - Uses the existing application theme
 */

import { Box, Typography } from "@mui/material";

export default function CreateContentHeader() {
  return (
    <Box>
      {/* Main page title */}
      <Typography
        component="h1"
        variant="h4"
        sx={{
          fontSize: {
            xs: "1.5rem",
            sm: "1.75rem",
            md: "2rem",
          },
          fontWeight: 700,
          color: "text.primary",
          mb: 0.75,
        }}
      >
        Create Content
      </Typography>

      {/* Page description */}
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{
          lineHeight: 1.7,
        }}
      >
        Create, customize and schedule engaging content
        for your social media platforms.
      </Typography>
    </Box>
  );
}
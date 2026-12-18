/**
 * AOSMM Vite Configuration
 *
 * Configures the React development server
 * and production build environment.
 */

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Export the Vite configuration
export default defineConfig({
    // Enable React support
    plugins: [react()],

    // Development server configuration
    preview: {host: "localhost", port: 5173, strictPort: true},
    server: {
        port: 5173,
        strictPort: true,
        host: "localhost",
    },
});
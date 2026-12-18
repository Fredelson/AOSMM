/**
 * AOSMM Application Entry Point
 *
 * Initializes React, Material UI, global fonts,
 * routing, query management and notifications.
 */

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// Material UI global theme
import { ThemeProvider, CssBaseline } from "@mui/material";

// Application routing
import { BrowserRouter } from "react-router-dom";

// API state management
import {
    QueryClient,
    QueryClientProvider,
} from "@tanstack/react-query";

// Global notifications
import { ToastContainer } from "react-toastify";

// Locally installed Inter fonts
import "@fontsource/inter/300.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";

// Notification styles
import "react-toastify/dist/ReactToastify.css";

// Application files
import App from "./App";
import useMediaLibraryStore from "./stores/useMediaLibraryStore";

import usePostStore from "./stores/usePostStore";
import useSettingsStore from "./stores/useSettingsStore";
import { subscribeChanges } from "./utils/localSync";

// Initial hydration and cross-tab refresh. Reads never migrate or erase data.
const refreshPosts = () => void usePostStore.getState().load().catch(() => {});
const refreshMedia = () => void useMediaLibraryStore.getState().hydrate();
const refreshSettings = () => useSettingsStore.getState().reload();
refreshPosts();
refreshMedia();
const unsubscribe = subscribeChanges(kind => {
    if (kind === "posts") refreshPosts();
    if (kind === "media") refreshMedia();
    if (kind === "settings") refreshSettings();
});
const onFocus = () => { refreshPosts(); refreshMedia(); refreshSettings(); };
const onStorage = event => { if (event.key === "aosmm.settings.v1") refreshSettings(); };
window.addEventListener("focus", onFocus);
window.addEventListener("storage", onStorage);
if (import.meta.hot) import.meta.hot.dispose(() => {
    unsubscribe();
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("storage", onStorage);
});
import theme from "./theme";
import "./index.css";

// Create a centralized query client
const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 1000 * 60 * 5,
            retry: 1,
            refetchOnWindowFocus: false,
        },
    },
});

// Render the application
createRoot(document.getElementById("root")).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <BrowserRouter>
                <ThemeProvider theme={theme}>
                    <CssBaseline />

                    {/* Main application */}
                    <App />

                    {/* Global notification container */}
                    <ToastContainer
                        position="top-right"
                        autoClose={3000}
                        hideProgressBar={false}
                        newestOnTop
                        closeOnClick
                        pauseOnHover
                        theme="light"
                    />
                </ThemeProvider>
            </BrowserRouter>
        </QueryClientProvider>
    </StrictMode>
);

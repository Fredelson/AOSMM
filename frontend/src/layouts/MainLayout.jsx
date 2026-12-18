
/**
 * AOSMM Main Application Layout
 *
 * Provides the persistent sidebar, professional header,
 * responsive navigation and dynamic application content.
 */

import { useState } from "react";

import {
    Box,
    useMediaQuery,
} from "@mui/material";

import { useTheme } from "@mui/material/styles";

import { Outlet } from "react-router-dom";

import Sidebar from "./Sidebar";
import Header from "./Header";

function MainLayout() {
    // Access the centralized application theme
    const theme = useTheme();

    // Detect mobile and tablet screen sizes
    const isMobile = useMediaQuery(
        theme.breakpoints.down("md")
    );

    // Desktop sidebar collapse state
    const [collapsed, setCollapsed] = useState(false);

    // Mobile sidebar visibility state
    const [mobileOpen, setMobileOpen] = useState(false);

    // Toggle sidebar according to current screen size
    const handleToggleSidebar = () => {
        if (isMobile) {
            setMobileOpen((previous) => !previous);
        } else {
            setCollapsed((previous) => !previous);
        }
    };

    // Close the mobile sidebar
    const handleMobileClose = () => {
        setMobileOpen(false);
    };

    return (
        <Box
            sx={{
                display: "flex",
                minHeight: "100vh",
                backgroundColor: "#F7F6F6",
            }}
        >
            {/* Persistent application sidebar */}
            <Sidebar
                collapsed={collapsed}
                isMobile={isMobile}
                mobileOpen={mobileOpen}
                onMobileClose={handleMobileClose}
            />

            {/* Main application workspace */}
            <Box
                sx={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                {/* Professional application header */}
                <Header
                    collapsed={collapsed}
                    isMobile={isMobile}
                    onToggleSidebar={handleToggleSidebar}
                />

                {/* Dynamic application page content */}
                <Box
                    component="main"
                    sx={{
                        flexGrow: 1,
                        minWidth: 0,
                        px: { xs: 2, sm: 3, xl: 4 },
                        pb: 3,
                    }}
                >
                    <Outlet />
                </Box>
            </Box>
        </Box>
    );
}

export default MainLayout;

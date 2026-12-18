import { useSession,isAdmin,adminPaths } from "../auth/session";

/**
 * AOSMM Main Sidebar
 *
 * Implements the approved Alpha Omega sidebar design.
 * Supports desktop, collapsed and mobile navigation.
 */

import {
    Box,
    Drawer,
    List,
} from "@mui/material";

import BrandLogo from "../components/common/BrandLogo";
import SidebarItem from "../components/common/SidebarItem";
import SidebarArtwork from "./SidebarArtwork";

import { navigationItems } from "../constants/navigation";
import { colors } from "../theme/colors";

// Official sidebar dimensions
const SIDEBAR_WIDTH = 252;
const COLLAPSED_WIDTH = 80;

function Sidebar({
    collapsed = false,
    isMobile = false,
    mobileOpen = false,
    onMobileClose,
}) {
    // Always display full navigation on mobile
    const isCollapsed = !isMobile && collapsed;

    // Determine the current sidebar width
    const sidebarWidth = isCollapsed
        ? COLLAPSED_WIDTH
        : SIDEBAR_WIDTH;

    const user=useSession(s=>s.user);
    return (
        <Drawer
            variant={isMobile ? "temporary" : "permanent"}
            open={isMobile ? mobileOpen : true}
            onClose={onMobileClose}
            sx={{
                width: isMobile ? 0 : sidebarWidth,
                flexShrink: 0,

                transition: "width 0.25s ease",

                // Drawer styling
                "& .MuiDrawer-paper": {
                    width: sidebarWidth,
                    boxSizing: "border-box",

                    background: `linear-gradient(
                        180deg,
                        #102438 0%,
                        ${colors.brand.navy} 100%
                    )`,

                    color: "#FFFFFF",
                    borderRight: "none",
                    overflowX: "hidden",

                    transition: "width 0.25s ease",
                },
            }}
        >
            {/* Sidebar content container */}
            <Box
                sx={{
                    position: "relative",
                    display: "flex",
                    flexDirection: "column",
                    minHeight: "100%",
                    overflow: "hidden",
                }}
            >
                {/* Decorative background artwork */}
                {!isCollapsed && <SidebarArtwork />}

                {/* Foreground branding and navigation */}
                <Box
                    sx={{
                        position: "relative",
                        zIndex: 1,
                    }}
                >
                    {/* Company branding */}
                    <BrandLogo collapsed={isCollapsed} />

                    {/* Official navigation menu */}
                    <List
                        component="nav"
                        aria-label="Main navigation"
                        disablePadding
                        sx={{
                            px: isCollapsed ? 1.25 : 1.25,
                        }}
                    >
                        {navigationItems.filter(item=>!adminPaths.has(item.path)||isAdmin(user)).map((item) => (
                            <SidebarItem
                                key={item.path}
                                item={item}
                                collapsed={isCollapsed}
                                onNavigate={
                                    isMobile
                                        ? onMobileClose
                                        : undefined
                                }
                            />
                        ))}
                    </List>
                </Box>

                {/* Preserve space for bottom artwork */}
                {!isCollapsed && (
                    <Box
                        sx={{
                            flexGrow: 1,
                            minHeight: 180,
                        }}
                    />
                )}
            </Box>
        </Drawer>
    );
}

export default Sidebar;

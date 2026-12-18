/**
 * AOSMM Main Header
 *
 * Implements the approved dashboard header design.
 * Combines reusable search, notifications, profile,
 * page heading and primary action components.
 *
 * Step 7.10.2:
 * - Fix Material UI layout property warnings.
 * - Move alignItems properties into sx.
 * - Preserve the existing responsive layout.
 * - Retain all existing header functionality.
 */

import {
    Box,
    IconButton,
    Stack,
    Tooltip,
} from "@mui/material";

import {
    CalendarDays,
    Menu,
    PanelLeftClose,
    Plus,
} from "lucide-react";

import {
    useLocation,
    useNavigate,
} from "react-router-dom";

// Import reusable header components
import GlobalSearch from "../components/common/GlobalSearch";
import NotificationMenu from "../components/common/NotificationMenu";
import ProfileMenu from "../components/common/ProfileMenu";
import PageHeader from "../components/common/PageHeader";
import PrimaryButton from "../components/common/PrimaryButton";

// Import centralized navigation configuration
import { navigationItems } from "../constants/navigation";

// Centralized page descriptions
const pageDescriptions = {
    "/users":"Create and manage staff accounts.",
    "/audit":"Review account activity and security audit records.",
    "/sessions":"Manage your active sessions and password.",
    "/database-reviews":"Review latest SQL content revisions before publishing.",
    "/campaigns":"Organize content by promotional campaign.",
    "/publishing-queue":"Review publishing readiness and local schedule records.",
    "/analytics": "Monitor saved content and recorded approval decisions.",
    "/approval-center": "Review and approve content before publishing.",
    "/dashboard":
        "Create, schedule and manage your travel agency's social media content.",

    "/create-content":
        "Create engaging content for your social media platforms.",

    "/calendar":
        "Plan, schedule and manage your social media content in a visual calendar.",

    "/media-library":
        "Organize and manage your flyers, photos and videos.",

    "/manage-posts":
        "Review, approve and manage your social media posts.",

    "/settings":
        "Manage your branding, social accounts and preferences.",
};

/**
 * Main application header.
 *
 * Supports desktop, tablet and mobile layouts.
 */
function Header({
    collapsed = false,
    isMobile = false,
    onToggleSidebar,
}) {
    // Retrieve the current application route
    const location = useLocation();

    // Application navigation
    const navigate = useNavigate();

    // Find the current navigation item
    const currentPage = navigationItems.find(
        (item) => item.path === location.pathname
    );

    // Determine whether the dashboard is active
    const isDashboard =
        location.pathname === "/dashboard";

    // Calendar uses the same shared header and primary action.
    const isCalendar = location.pathname === "/calendar";
    const showCreateAction = isDashboard || isCalendar;

    // Determine the current page heading
    const pageTitle = isDashboard
        ? "AOSMM Dashboard"
        : isCalendar ? "Content Calendar" : currentPage?.title || (location.pathname==="/database-reviews"?"Database Reviews":"AOSMM");

    // Retrieve current page description
    const pageDescription =
        pageDescriptions[location.pathname] || "";

    return (
        <Box
            component="header"
            sx={{
                width: "100%",
                px: { xs: 2, sm: 3, xl: 4 },
                pt: { xs: 2, md: 2 },

                // Compact dashboard header spacing
                pb: 1.25,

                // Responsive header grid layout
                display: "grid",
                gridTemplateColumns: {
                    xs: "minmax(0, 1fr)",
                    lg: "minmax(0, 1fr) auto",
                },

                alignItems: "center",
                columnGap: 2,
                rowGap: 1,
            }}
        >
            {/* Left side: sidebar toggle and page heading */}
            <Stack
                direction="row"
                spacing={1}
                sx={{
                    // FIX: Keep alignment inside sx
                    // to prevent invalid DOM properties.
                    alignItems: "flex-start",

                    minWidth: 0,
                    gridRow: { xs: 2, lg: 1 },
                }}
            >
                {/* Desktop sidebar toggle */}
                {!isMobile && (
                    <Tooltip title="Toggle sidebar">
                        <IconButton
                            onClick={onToggleSidebar}
                            aria-label="Toggle sidebar"
                            sx={{
                                color: "secondary.main",
                                mt: 0.25,
                            }}
                        >
                            {collapsed ? (
                                <Menu size={21} />
                            ) : (
                                <PanelLeftClose size={21} />
                            )}
                        </IconButton>
                    </Tooltip>
                )}

                {isCalendar && <Box sx={{ display: "flex", color: "secondary.main", mt: 0.5 }}><CalendarDays size={34} /></Box>}
                {/* Dynamic page heading */}
                <PageHeader
                    eyebrow={
                        isDashboard
                            ? "WELCOME BACK"
                            : undefined
                    }
                    title={pageTitle}
                    subtitle={pageDescription}
                />
            </Stack>

            {/* Right side: search and user controls */}
            <Stack
                spacing={1}
                sx={{
                    minWidth: 0,
                    gridRow: { xs: 1, lg: 1 },
                    gridColumn: { xs: 1, lg: 2 },
                }}
            >
                {/* Search, notifications and profile */}
                <Stack
                    direction="row"
                    spacing={{ xs: 0.5, sm: 1 }}
                    sx={{
                        // FIX: Move alignItems into sx
                        // for Material UI compatibility.
                        alignItems: "center",
                    }}
                >
                    {/* Mobile sidebar toggle */}
                    {isMobile && (
                        <IconButton
                            onClick={onToggleSidebar}
                            aria-label="Open sidebar"
                            sx={{
                                color: "secondary.main",
                            }}
                        >
                            <Menu size={24} />
                        </IconButton>
                    )}

                    {/* Global search */}
                    <Box
                        sx={{
                            flex: 1,
                            minWidth: 0,
                        }}
                    >
                        <GlobalSearch />
                    </Box>

                    {/* Notification dropdown */}
                    <NotificationMenu />

                    {/* User profile dropdown */}
                    <ProfileMenu />
                </Stack>

                {/* Dashboard primary action — desktop */}
                {showCreateAction && (
                    <Box
                        sx={{
                            display: {
                                xs: "none",
                                lg: "flex",
                            },
                            justifyContent: "flex-end",
                        }}
                    >
                        <PrimaryButton
                            startIcon={<Plus size={23} />}
                            onClick={() =>
                                navigate("/create-content")
                            }
                        >
                            Create Content
                        </PrimaryButton>
                    </Box>
                )}
            </Stack>

            {/* Mobile and tablet primary action */}
            {showCreateAction && (
                <Box
                    sx={{
                        display: {
                            xs: "flex",
                            lg: "none",
                        },
                        justifyContent: "flex-end",
                    }}
                >
                    <PrimaryButton
                        startIcon={<Plus size={21} />}
                        onClick={() =>
                            navigate("/create-content")
                        }
                    >
                        Create Content
                    </PrimaryButton>
                </Box>
            )}
        </Box>
    );
}

// Export the main application header
export default Header;

/**
 * AOSMM Sidebar Item Component
 *
 * Reusable navigation button with active styling,
 * hover effects and collapsed-mode tooltips.
 */

import {
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Tooltip,
} from "@mui/material";

import { NavLink } from "react-router-dom";

import { colors } from "../../theme/colors";

function SidebarItem({
    item,
    collapsed = false,
    onNavigate,
}) {
    // Get the icon from the navigation configuration
    const Icon = item.icon;

    return (
        <Tooltip
            title={collapsed ? item.title : ""}
            placement="right"
            arrow
        >
            <ListItemButton
                component={NavLink}
                to={item.path}
                end
                onClick={onNavigate}
                aria-label={item.title}
                sx={{
                    minHeight: 58,
                    mb: 0.25,
                    px: collapsed ? 1 : 2.5,
                    borderRadius: "15px",

                    justifyContent: collapsed
                        ? "center"
                        : "flex-start",

                    color: "#FFFFFF",

                    transition: "background 0.2s ease",

                    // Inactive hover effect
                    "&:hover": {
                        backgroundColor:
                            "rgba(255,255,255,0.07)",
                    },

                    // Active gold gradient
                    "&.active": {
                        background: `linear-gradient(
                            180deg,
                            ${colors.brand.goldLight} 0%,
                            ${colors.brand.goldDark} 100%
                        )`,
                        color: "#FFFFFF",
                        boxShadow:
                            "0 4px 12px rgba(0,0,0,0.15)",
                    },

                    // Active hover effect
                    "&.active:hover": {
                        background: `linear-gradient(
                            180deg,
                            ${colors.brand.gold} 0%,
                            ${colors.brand.goldDark} 100%
                        )`,
                    },
                }}
            >
                {/* Navigation icon */}
                <ListItemIcon
                    sx={{
                        minWidth: collapsed ? 0 : 48,
                        color: "inherit",
                    }}
                >
                    <Icon
                        size={23}
                        strokeWidth={1.8}
                    />
                </ListItemIcon>

                {/* Navigation text */}
                {!collapsed && (
                    <ListItemText
                        primary={item.title}
                        slotProps={{
                            primary: {
                                sx: {
                                    fontSize: "0.95rem",
                                    fontWeight: 500,
                                    whiteSpace: "nowrap",
                                },
                            },
                        }}
                    />
                )}
            </ListItemButton>
        </Tooltip>
    );
}

export default SidebarItem;

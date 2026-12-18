/**
 * AOSMM Notification Menu
 *
 * Displays sample notifications and supports
 * individual and bulk mark-as-read actions.
 */

import { useState } from "react";

import {
    Avatar,
    Badge,
    Box,
    Button,
    Divider,
    IconButton,
    List,
    ListItemButton,
    Popover,
    Stack,
    Tooltip,
    Typography,
} from "@mui/material";

import {
    Bell,
    CircleCheck,
    Clock,
    Info,
    CheckCheck,
} from "lucide-react";

import { useNavigate } from "react-router-dom";
import usePostStore from "../../stores/usePostStore";
import useSettingsStore from "../../stores/useSettingsStore";
import useDubaiClock from "../../hooks/useDubaiClock";
import { recordNotices } from "../../utils/dashboardRecords";

// Notification icon and color configuration
const notificationTypes = {
    success: {
        icon: CircleCheck,
        color: "#16A34A",
        background: "#DCFCE7",
    },
    warning: {
        icon: Clock,
        color: "#B8962E",
        background: "#FEF3C7",
    },
    info: {
        icon: Info,
        color: "#2563EB",
        background: "#DBEAFE",
    },
};

function NotificationMenu() {
    // Dropdown anchor element
    const [anchorEl, setAnchorEl] = useState(null);

    // Notices are derived from current records. Read state lasts for this app session.
    const posts = usePostStore(s => s.posts);
    const settings = useSettingsStore(s => s.values);
    const now = useDubaiClock();
    const navigate = useNavigate();
    const [readIds, setReadIds] = useState([]);
    const notifications = recordNotices(posts,settings,now).map(n => ({...n,read:readIds.includes(n.id)}));

    // Calculate unread notification count
    const unreadCount = notifications.filter(
        (notification) => !notification.read
    ).length;

    // Open notification dropdown
    const handleOpen = (event) => {
        setAnchorEl(event.currentTarget);
    };

    // Close notification dropdown
    const handleClose = () => {
        setAnchorEl(null);
    };

    function openNotice(notification) {
        setReadIds(previous => [...new Set([...previous,notification.id])]);
        handleClose();
        navigate(notification.path);
    }
    function handleMarkAllAsRead() {
        setReadIds(previous => [...new Set([...previous,...notifications.map(n=>n.id)])]);
    }

    return (
        <>
            {/* Notification bell */}
            <Tooltip title="Notifications">
                <IconButton
                    onClick={handleOpen}
                    aria-label={`Notifications, ${unreadCount} unread`}
                    aria-expanded={Boolean(anchorEl)}
                    sx={{ color: "secondary.main" }}
                >
                    <Badge
                        color="error"
                        variant="dot"
                        invisible={unreadCount === 0}
                        overlap="circular"
                    >
                        <Bell size={24} strokeWidth={1.8} />
                    </Badge>
                </IconButton>
            </Tooltip>

            {/* Notification dropdown */}
            <Popover
                open={Boolean(anchorEl)}
                anchorEl={anchorEl}
                onClose={handleClose}
                anchorOrigin={{
                    vertical: "bottom",
                    horizontal: "right",
                }}
                transformOrigin={{
                    vertical: "top",
                    horizontal: "right",
                }}
                slotProps={{
                    paper: {
                        sx: {
                            width: 380,
                            maxWidth: "calc(100vw - 24px)",
                            mt: 1.5,
                            borderRadius: 3,
                            border: "1px solid",
                            borderColor: "divider",
                            boxShadow:
                                "0 10px 35px rgba(15,23,42,0.12)",
                        },
                    },
                }}
            >
                {/* Dropdown heading */}
                <Stack
                    direction="row"
                    sx={{ alignItems: "center", justifyContent: "space-between",  p: 2 }}
                >
                    <Box>
                        <Typography variant="h6">
                            Notifications
                        </Typography>

                        <Typography
                            variant="caption"
                            color="text.secondary"
                        >
                            {unreadCount} unread notifications
                        </Typography>
                    </Box>

                    <Button
                        size="small"
                        startIcon={<CheckCheck size={15} />}
                        onClick={handleMarkAllAsRead}
                        disabled={unreadCount === 0}
                        sx={{
                            color: "primary.dark",
                            fontSize: "0.75rem",
                        }}
                    >
                        Mark all as read
                    </Button>
                </Stack>

                <Divider />

                {/* Notification list */}
                <List
                    disablePadding
                    sx={{
                        maxHeight: 400,
                        overflowY: "auto",
                    }}
                >
                    {!notifications.length && <Typography sx={{p:2}} color="text.secondary">No current notifications.</Typography>}
                    {notifications.map((notification) => {
                        // Select icon configuration
                        const config =
                            notificationTypes[notification.type]
                            || notificationTypes.info;

                        const Icon = config.icon;

                        return (
                            <ListItemButton
                                key={notification.id}
                                onClick={() =>
                                    openNotice(notification)
                                }
                                sx={{
                                    alignItems: "flex-start",
                                    gap: 1.5,
                                    p: 2,

                                    backgroundColor:
                                        notification.read
                                            ? "#FFFFFF"
                                            : "#FFFCF4",

                                    borderBottom: "1px solid",
                                    borderColor: "divider",
                                }}
                            >
                                {/* Notification type icon */}
                                <Avatar
                                    sx={{
                                        width: 36,
                                        height: 36,
                                        backgroundColor:
                                            config.background,
                                        color: config.color,
                                    }}
                                >
                                    <Icon size={19} />
                                </Avatar>

                                {/* Notification details */}
                                <Box sx={{ flex: 1 }}>
                                    <Typography
                                        variant="body2"
                                        fontWeight={600}
                                    >
                                        {notification.title}
                                    </Typography>

                                    <Typography
                                        variant="body2"
                                        color="text.secondary"
                                        sx={{ mt: 0.5 }}
                                    >
                                        {notification.message}
                                    </Typography>

                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                        sx={{
                                            display: "block",
                                            mt: 0.75,
                                        }}
                                    >
                                        {notification.time && Number.isFinite(Date.parse(notification.time)) ? new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dubai",dateStyle:"medium",timeStyle:"short"}).format(new Date(notification.time)) : ""}
                                    </Typography>
                                </Box>

                                {/* Unread indicator */}
                                {!notification.read && (
                                    <Box
                                        sx={{
                                            width: 8,
                                            height: 8,
                                            borderRadius: "50%",
                                            backgroundColor:
                                                "primary.main",
                                            mt: 1,
                                        }}
                                    />
                                )}
                            </ListItemButton>
                        );
                    })}
                </List>

                {/* Sample data notice */}
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                        display: "block",
                        textAlign: "center",
                        p: 1.5,
                    }}
                >
                    Local notifications from saved posts
                </Typography>
            </Popover>
        </>
    );
}

export default NotificationMenu;

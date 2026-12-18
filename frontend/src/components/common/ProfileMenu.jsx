/**
 * AOSMM Profile Menu
 *
 * Displays the current sample user and
 * provides account-related navigation.
 */

import { useState } from "react";

import {
    Avatar,
    Box,
    Divider,
    Menu,
    MenuItem,
    ListItemIcon,
    Stack,
    Typography,
    ButtonBase,
} from "@mui/material";

import {
    ChevronDown,
    UserRound,
    Settings,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import useSettingsStore from "../../stores/useSettingsStore";

function ProfileMenu() {
    const settings = useSettingsStore(s => s.values);
    // Local workspace identity is not an authenticated administrator account.
    const currentUser = {name:settings.companyName,email:settings.email,avatar:settings.logo,
        initials:settings.companyName.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase(),role:"Local workspace"};
    // Profile dropdown anchor
    const [anchorEl, setAnchorEl] = useState(null);

    // Application navigation
    const navigate = useNavigate();

    // Open profile menu
    const handleOpen = (event) => {
        setAnchorEl(event.currentTarget);
    };

    // Close profile menu
    const handleClose = () => {
        setAnchorEl(null);
    };

    // Navigate to settings
    const handleSettings = () => {
        handleClose();
        navigate("/settings");
    };

    return (
        <>
            {/* Profile avatar button */}
            <ButtonBase
                onClick={handleOpen}
                aria-label="Open profile menu"
                aria-haspopup="menu"
                aria-expanded={Boolean(anchorEl)}
                sx={{
                    borderRadius: 2,
                    p: 0.5,
                }}
            >
                <Stack
                    direction="row"
                    spacing={1.5}
                 sx={{ alignItems: "center" }}> 
                    {/* User avatar */}
                    <Avatar
                        src={currentUser.avatar || undefined}
                        alt={currentUser.name}
                        sx={{
                            width: 43,
                            height: 43,
                            background:
                                "linear-gradient(135deg, #D9AA49, #AC781C)",
                            color: "#FFFFFF",
                            fontSize: "0.9rem",
                            fontWeight: 600,
                        }}
                    >
                        {currentUser.initials}
                    </Avatar>

                    {/* Dropdown indicator */}
                    <Box
                        sx={{
                            color: "secondary.main",
                            display: {
                                xs: "none",
                                sm: "flex",
                            },
                        }}
                    >
                        <ChevronDown size={18} />
                    </Box>
                </Stack>
            </ButtonBase>

            {/* Profile dropdown menu */}
            <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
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
                            width: 260,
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
                {/* User information */}
                <Box sx={{ px: 2, py: 1.5 }}>
                    <Typography fontWeight={600}>
                        {currentUser.name}
                    </Typography>

                    <Typography
                        variant="body2"
                        color="text.secondary"
                    >
                        {currentUser.role}
                    </Typography>

                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ overflowWrap: "anywhere" }}
                    >
                        {currentUser.email}
                    </Typography>
                </Box>

                <Divider />

                {/* Profile settings shortcut */}
                <MenuItem onClick={handleSettings}>
                    <ListItemIcon>
                        <UserRound size={18} />
                    </ListItemIcon>

                    My Profile
                </MenuItem>

                {/* Application settings shortcut */}
                <MenuItem onClick={handleSettings}>
                    <ListItemIcon>
                        <Settings size={18} />
                    </ListItemIcon>

                    Settings
                </MenuItem>

                <Divider />

                {/* Temporary frontend account notice */}
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                        display: "block",
                        px: 2,
                        py: 1,
                    }}
                >
                    Frontend only · No authentication
                </Typography>
            </Menu>
        </>
    );
}

export default ProfileMenu;

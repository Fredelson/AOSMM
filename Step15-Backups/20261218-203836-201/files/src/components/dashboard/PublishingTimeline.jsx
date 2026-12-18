/**
 * AOSMM - Today's Publishing Timeline
 *
 * Displays:
 * - Today's date in Dubai timezone
 * - Publishing activity times
 * - Post titles
 * - Social media platforms
 * - Flyer thumbnails
 * - Publishing status
 * - Post action menu
 *
 * Frontend only — times represent saved schedules, not confirmed publishing timestamps.
 */

import { useState } from "react";

// Material UI components
import {
  Box,
  Paper,
  Stack,
  Typography,
  Chip,
  Avatar,
  IconButton,
  Menu,
  MenuItem,
  Divider,
} from "@mui/material";

// Material UI icons
import CalendarTodayIcon from "@mui/icons-material/CalendarToday";
import CheckIcon from "@mui/icons-material/Check";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import ImageIcon from "@mui/icons-material/Image";
import FacebookIcon from "@mui/icons-material/Facebook";
import InstagramIcon from "@mui/icons-material/Instagram";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import MusicNoteIcon from "@mui/icons-material/MusicNote";
import VisibilityIcon from "@mui/icons-material/Visibility";

// React Router
import { useNavigate } from "react-router-dom";

// Shared media URL helper
import useMediaObjectUrl from "../../hooks/useMediaObjectUrl";

// AOSMM brand colors
// Shared dashboard card styling
import { DASHBOARD_CONFIG } from "../../constants/dashboard";

const GOLD = "#B58B27";
const NAVY = "#102337";

/**
 * Status chip configuration.
 *
 * Keeps the status colors consistent
 * throughout the timeline.
 */
const statusStyles = {
  Published: {
    backgroundColor: "#DCFCE7",
    color: "#15803D",
  },

  Scheduled: {
    backgroundColor: "#DBEAFE",
    color: "#1D4ED8",
  },

  "Pending approval": {
    backgroundColor: "#FEF3C7", color: "#92400E",
  },
  Approved: { backgroundColor: "#DCFCE7", color: "#15803D" },
  Rejected: { backgroundColor: "#FEE2E2", color: "#B91C1C" },
  Pending: {
    backgroundColor: "#F1F5F9",
    color: "#475569",
  },

  Failed: {
    backgroundColor: "#FEE2E2",
    color: "#B91C1C",
  },
};

/**
 * Returns the appropriate social media icon.
 *
 * TikTok temporarily uses a music note icon
 * to avoid installing another icon package.
 */
function PlatformIcon({ platform }) {
  const iconStyle = {
    fontSize: 18,
  };

  switch (platform.toLowerCase()) {
    case "facebook":
      return (
        <FacebookIcon
          sx={{ ...iconStyle, color: "#1877F2" }}
        />
      );

    case "instagram":
      return (
        <InstagramIcon
          sx={{ ...iconStyle, color: "#E4405F" }}
        />
      );

    case "whatsapp":
      return (
        <WhatsAppIcon
          sx={{ ...iconStyle, color: "#25D366" }}
        />
      );

    case "tiktok":
      return (
        <MusicNoteIcon
          sx={{ ...iconStyle, color: "#111827" }}
        />
      );

    default:
      return null;
  }
}

/**
 * Main Publishing Timeline component.
 *
 * The activities prop allows this component
 * to receive real API data in the future.
 */
// One object URL per image, revoked by the shared hook when unmounted.
function TimelineThumbnail({ file, title }) {
    const { url } = useMediaObjectUrl(file);
    if (!file) return null;
    return <Avatar variant="rounded" src={file.type?.startsWith("image/") ? url : undefined} alt={title}
        sx={{width:32,height:38,bgcolor:"#F1F5F9",color:"#94A3B8",borderRadius:1.5}}><ImageIcon/></Avatar>;
}

export default function PublishingTimeline({
  activities = [],
}) {
  // React Router navigation
  const navigate = useNavigate();

  // Controls the post action menu
  const [anchorEl, setAnchorEl] = useState(null);

  // Stores the selected activity
  const [selectedActivity, setSelectedActivity] =
    useState(null);

  // Determines whether the menu is open
  const menuOpen = Boolean(anchorEl);

  /**
   * Format today's date using Dubai timezone.
   */
  const today = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dubai",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  /**
   * Open the action menu.
   */
  const handleMenuOpen = (event, activity) => {
    setAnchorEl(event.currentTarget);
    setSelectedActivity(activity);
  };

  /**
   * Close the action menu.
   */
  const handleMenuClose = () => {
    setAnchorEl(null);
    setSelectedActivity(null);
  };

  /**
   * Navigate to Manage Posts.
   *
   * Selected post details can be handled
   * by the Manage Posts module later.
   */
  const handleViewPost = () => {
    if (selectedActivity) navigate("/manage-posts?postId=" + encodeURIComponent(selectedActivity.id));

    handleMenuClose();
  };

  return (
    <Paper
      elevation={0}
      sx={{
        p: { xs: 2, lg: 1.75 },
        borderRadius: DASHBOARD_CONFIG.cardRadius,
        border: `1px solid ${DASHBOARD_CONFIG.cardBorder}`,
        backgroundColor: DASHBOARD_CONFIG.cardBackground,
        boxShadow: DASHBOARD_CONFIG.cardShadow,
        minWidth: 0,
      }}
    >
      {/* ==============================
          TIMELINE HEADER
      ============================== */}

      <Stack
        direction="row"
        spacing={1.5}
        sx={{ alignItems: "flex-start",  mb: 1.5 }}
      >
        {/* Gold calendar icon */}
        <CalendarTodayIcon
          sx={{
            color: GOLD,
            fontSize: 29,
            mt: 0.3,
          }}
        />

        {/* Header title and current date */}
        <Box>
          <Typography
            sx={{
              fontSize: "1.05rem",
              fontWeight: 700,
              color: NAVY,
              lineHeight: 1.4,
            }}
          >
            Today's Publishing Timeline
          </Typography>

          <Typography
            variant="body2"
            sx={{
              color: "text.secondary",
              mt: 0.3,
            }}
          >
            {today}
          </Typography>
        </Box>
      </Stack>

      {/* ==============================
          EMPTY STATE
      ============================== */}

      {activities.length === 0 && (
        <Box
          sx={{
            py: 5,
            textAlign: "center",
          }}
        >
          <CalendarTodayIcon
            sx={{
              fontSize: 36,
              color: "#CBD5E1",
              mb: 1,
            }}
          />

          <Typography
            variant="body2"
            color="text.secondary"
          >
            No publishing activities for today.
          </Typography>
        </Box>
      )}

      {/* ==============================
          TIMELINE ACTIVITIES
      ============================== */}

      <Box>
        {activities.map((activity, index) => {
          // Determine the current activity status
          const isCompleted =
            activity.status === "Published";

          const isScheduled =
            activity.status === "Scheduled";

          // Identify the final timeline activity
          const isLast =
            index === activities.length - 1;

          // Retrieve the matching status colors
          const chipStyle =
            statusStyles[activity.status] ||
            statusStyles.Pending;

          return (
            <Box
              key={activity.id}
              sx={{
                display: "flex",
                alignItems: "stretch",
                gap: 0.75,
                minHeight: 48,
              }}
            >
              {/* ==========================
                  VERTICAL TIMELINE INDICATOR
              ========================== */}

              <Box
                sx={{
                  position: "relative",
                  width: 18,
                  flexShrink: 0,
                  display: "flex",
                  justifyContent: "center",
                }}
              >
                {/* Vertical connecting line */}
                {!isLast && (
                  <Box
                    sx={{
                      position: "absolute",
                      top: 20,
                      bottom: -20,
                      width: "2px",
                      backgroundColor: "#E2E8F0",
                    }}
                  />
                )}

                {/* Activity status circle */}
                <Box
                  sx={{
                    position: "relative",
                    zIndex: 1,
                    mt: "12px",
                    width: 18,
                    height: 18,
                    borderRadius: "50%",

                    backgroundColor:
                      isCompleted || isScheduled
                        ? GOLD
                        : "#FFFFFF",

                    border:
                      isCompleted || isScheduled
                        ? `1px solid ${GOLD}`
                        : "2px solid #CBD5E1",

                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {/* Completed check mark */}
                  {isCompleted && (
                    <CheckIcon
                      sx={{
                        fontSize: 13,
                        color: "#FFFFFF",
                      }}
                    />
                  )}
                </Box>
              </Box>

              {/* ==========================
                  ACTIVITY CONTENT
              ========================== */}

              <Box
                sx={{
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <Stack
                  direction="row"
                  useFlexGap
                  spacing={0.75}
                  sx={{ alignItems: "center", 
                    flexWrap: "wrap", // Allow narrow timeline rows to wrap
                    minHeight: 48,
                    py: 0.75,
                  }}
                >
                  {/* Publishing time */}
                  <Typography
                    sx={{
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: NAVY,
                      whiteSpace: "nowrap",
                      minWidth: 56,
                    }}
                  >
                    {activity.time}
                  </Typography>

                  {/* Optional flyer thumbnail */}
                  <TimelineThumbnail file={activity.media} title={activity.title}/>

                  {/* Post title and platform icons */}
                  <Box
                    sx={{
                      flex: "1 1 105px",
                      minWidth: 0,
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: "0.78rem",
                        fontWeight: isScheduled
                          ? 700
                          : 400,
                        color: NAVY,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {activity.title}
                    </Typography>

                    {/* Social media platforms */}
                    {activity.platforms?.length > 0 && (
                      <Stack
                        direction="row"
                        spacing={0.6}
                        sx={{ mt: 0.7 }}
                      >
                        {activity.platforms.map(
                          (platform) => (
                            <PlatformIcon
                              key={platform}
                              platform={platform}
                            />
                          )
                        )}
                      </Stack>
                    )}
                  </Box>

                  {/* Publishing status */}
                  {(
                    <Chip
                      label={activity.status}
                      size="small"
                      sx={{
                        ...chipStyle,
                        height: 23,
                        fontSize: "0.65rem",
                        fontWeight: 600,
                        borderRadius: 2,

                        "& .MuiChip-label": {
                          px: 1,
                        },
                      }}
                    />
                  )}

                  {/* Scheduled post action menu */}
                  {(
                    <IconButton
                      size="small"
                      aria-label={`Actions for ${activity.title}`}
                      onClick={(event) =>
                        handleMenuOpen(event, activity)
                      }
                      sx={{
                        color: NAVY,
                        p: 0.3,
                      }}
                    >
                      <MoreVertIcon
                        sx={{ fontSize: 19 }}
                      />
                    </IconButton>
                  )}
                </Stack>

                {/* Activity separator */}
                {!isLast && (
                  <Divider
                    sx={{
                      borderColor: "#F1F5F9",
                    }}
                  />
                )}
              </Box>
            </Box>
          );
        })}
      </Box>

      {/* ==============================
          POST ACTION MENU
      ============================== */}

      <Menu
        anchorEl={anchorEl}
        open={menuOpen}
        onClose={handleMenuClose}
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
              mt: 0.5,
              borderRadius: 2,
              minWidth: 160,
              boxShadow:
                "0 5px 20px rgba(0,0,0,0.12)",
            },
          },
        }}
      >
        {/* Navigate to Manage Posts */}
        <MenuItem onClick={handleViewPost}>
          <VisibilityIcon
            sx={{
              fontSize: 19,
              mr: 1.2,
              color: GOLD,
            }}
          />

          <Typography variant="body2">
            View Post
          </Typography>
        </MenuItem>
      </Menu>
    </Paper>
  );
}

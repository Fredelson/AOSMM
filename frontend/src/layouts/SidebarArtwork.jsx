
/**
 * AOSMM Sidebar Artwork
 *
 * Decorative travel-themed artwork displayed
 * at the bottom of the expanded sidebar.
 */

import { useId } from "react";
import { Box } from "@mui/material";

function SidebarArtwork() {
    // Generate a unique SVG gradient identifier
    const gradientId = useId();

    return (
        <Box
            aria-hidden="true"
            sx={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                height: "100%",
                pointerEvents: "none",
                overflow: "hidden",
            }}
        >
            <svg
                viewBox="0 215 252 205"
                preserveAspectRatio="xMidYMid slice"
                width="100%"
                height="100%"
                style={{ display: "block" }}
            >
                {/* Sunset sky gradient */}
                <defs>
                    <linearGradient
                        id={gradientId}
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                    >
                        <stop
                            offset="0%"
                            stopColor="#102438"
                            stopOpacity="0"
                        />

                        <stop
                            offset="35%"
                            stopColor="#344960"
                        />

                        <stop
                            offset="65%"
                            stopColor="#D5A87B"
                        />

                        <stop
                            offset="78%"
                            stopColor="#F4C78A"
                        />

                        <stop
                            offset="100%"
                            stopColor="#102438"
                        />
                    </linearGradient>
                </defs>

                {/* Sky background */}
                <rect
                    width="252"
                    height="420"
                    fill={`url(#${gradientId})`}
                />

                {/* Distant mountain range */}
                <path
                    d="M0 330 L38 300 L70 316
                       L112 285 L150 303
                       L205 254 L252 234
                       V420 H0 Z"
                    fill="#42566B"
                />

                {/* Middle mountain range */}
                <path
                    d="M0 365 L45 342 L86 350
                       L130 310 L170 325
                       L215 295 L252 309
                       V420 H0 Z"
                    fill="#263C53"
                />

                {/* Foreground mountain range */}
                <path
                    d="M0 395 L58 368 L102 389
                       L160 350 L210 365
                       L252 340 V420 H0 Z"
                    fill="#102438"
                />

                {/* Airplane silhouette */}
                <g transform="translate(45 255) rotate(-16)">
                    <path
                        d="M0 6 L17 6 L8 -8
                           L15 -8 L32 5
                           L76 3 Q88 6 76 11
                           L36 12 L17 28
                           L9 28 L21 12
                           L0 12 Z"
                        fill="#DCE2E8"
                        stroke="#405166"
                        strokeWidth="1.5"
                    />

                    {/* Aircraft underside */}
                    <path
                        d="M0 10 L76 8
                           Q85 7 76 11
                           L36 12 L0 12 Z"
                        fill="#34475D"
                    />
                </g>
            </svg>
        </Box>
    );
}

export default SidebarArtwork;

/**
 * AOSMM Content Editor
 *
 * Step 7.1:
 * - Content editor foundation.
 * - Approved layout and alignment.
 *
 * Step 7.3:
 * - Interactive content type selection.
 *
 * Step 7.4:
 * - React Hook Form integration.
 * - Functional content title.
 * - Zod validation.
 *
 * Step 7.5:
 * - Functional media uploader.
 * - React Dropzone integration.
 * - Content-specific media validation.
 * - Preserve selected media.
 *
 * Frontend only.
 */

// Material UI components.
import {
    Box,
    Paper,
    Typography,
    Button,
    Divider,
} from "@mui/material";

// React Hook Form controller.
import { useState } from "react";
import PlanningFields from "./PlanningFields";
import TemplateLibrary from "./TemplateLibrary";
import MediaPreflight from "./MediaPreflight";
import AiCaptionDialog from "./AiCaptionDialog";

import { Controller, useController } from "react-hook-form";

// Existing working AI Assistant icon.
import AutoAwesomeOutlinedIcon from
    "@mui/icons-material/AutoAwesomeOutlined";

// Existing content type selector.
import ContentTypeSelector from
    "./ContentTypeSelector";

// Existing title field.
import ContentTitleField from
    "./ContentTitleField";

// Functional caption field (Step 7.7).
import CaptionField from "./CaptionField";
import CaptionCharacterCounter from "./CaptionCharacterCounter";

// New functional media uploader.
import MediaUploader from
    "./MediaUploader";

// Centralized content type constants.
import {
    DEFAULT_CONTENT_TYPE,
} from "../../constants/contentTypes";

// Official application colors.
import { colors } from "../../theme/colors";

/**
 * Main content editor.
 *
 * Props:
 * control   - React Hook Form control.
 * trigger   - Form validation method.
 * getValues - Retrieve current form values.
 */
export default function ContentEditor({
    control,
    trigger,
    getValues,
    initialAssistantOpen = false,
    onAssistantClose,
}) {

    // Share the existing caption field with the assistant.
    const { field: captionField } = useController({ name: "caption", control });
    const [assistantOpen, setAssistantOpen] = useState(initialAssistantOpen);

    return (
        <Paper
            variant="outlined"
            sx={{
                borderRadius: "12px",
                borderColor: colors.border.light,
                bgcolor: colors.background.paper,
                overflow: "hidden",
            }}
        >

            {/* ======================================
                SECTION 1: PANEL HEADER
                ====================================== */}

            <Box sx={{ p: 2.5 }}>

                <Typography
                    variant="h6"
                    sx={{
                        fontWeight: 700,
                        color: colors.brand.navy,
                    }}
                >
                    Content Details
                </Typography>

                <Typography
                    variant="body2"
                    sx={{
                        mt: 0.5,
                        color: colors.text.secondary,
                    }}
                >
                    Prepare your content before selecting
                    your publishing platforms.
                </Typography>

            </Box>

            <Divider />

            {/* ======================================
                MAIN EDITOR WORKSPACE
                ====================================== */}

            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 3,

                    p: {
                        xs: 2,
                        sm: 2.5,
                    },
                }}
            >

                {/* ==================================
                    SECTION 2: CONTENT TYPE
                    ================================== */}

                <Controller
                    name="contentType"
                    control={control}
                    render={({ field }) => (
                        <ContentTypeSelector

                            value={
                                field.value ??
                                DEFAULT_CONTENT_TYPE
                            }

                            /**
                             * Revalidate media whenever
                             * the content type changes.
                             *
                             * Existing files are retained
                             * to prevent accidental loss.
                             */
                            onChange={async (newType) => {

                                field.onChange(newType);

                                await trigger([
                                    "contentType",
                                    "media",
                                ]);
                            }}
                        />
                    )}
                />

                {/* ==================================
                    SECTION 3: CONTENT TITLE

                    Retain our working Step 7.4
                    title validation.
                    ================================== */}

                <ContentTitleField
                    control={control}
                />

                {/* ==================================
                    SECTION 4: MEDIA UPLOAD

                    Step 7.5:
                    Replace the static upload layout
                    with the functional uploader.
                    ================================== */}

                <MediaUploader
                    control={control}
                    getValues={getValues}
                />

                {/* ==================================
                    SECTION 5: CAPTION EDITOR

                    Manual editor: Step 7.7.
                    AI Assistant: Step 7.8.
                    Character counter: Step 7.9.
                    ================================== */}

                <Box>

                    {/* Caption heading and AI Assistant */}
                    <Box
                        sx={{
                            display: "flex",
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            width: "100%",
                            gap: 1,
                            mb: 1,
                        }}
                    >

                        {/* Caption heading */}
                        <Typography
                            variant="subtitle2"
                            sx={{ fontWeight: 600 }}
                        >
                            Caption
                        </Typography>

                        {/* Open the local caption assistant */}
                        <Button
                            size="small"
                            variant="outlined"
                            type="button"
                            onClick={() => setAssistantOpen(true)}
                            startIcon={
                                <AutoAwesomeOutlinedIcon />
                            }
                            sx={{
                                borderRadius: "8px",
                                textTransform: "none",
                            }}
                        >
                            AI Assistant
                        </Button>

                    </Box>

                    {/* Controlled caption input. */}
                    <CaptionField control={control} />
                    <TemplateLibrary caption={captionField.value||""} onApply={captionField.onChange}/>

                    {/* Step 7.9: subscribe to the same caption form value. */}
                    <CaptionCharacterCounter control={control} />

                </Box>

            </Box>

            <Box sx={{p:2.5,display:"grid",gap:2}}><PlanningFields control={control}/><MediaPreflight control={control}/></Box>
            {assistantOpen && (
                <AiCaptionDialog
                    title={getValues("title")}
                    currentCaption={captionField.value ?? ""}
                    onClose={() => { setAssistantOpen(false); onAssistantClose?.(); }}
                    onApply={(value) => {
                        captionField.onChange(value);
                        setAssistantOpen(false);
                        onAssistantClose?.();
                        void trigger("caption");
                    }}
                />
            )}
        </Paper>
    );
}

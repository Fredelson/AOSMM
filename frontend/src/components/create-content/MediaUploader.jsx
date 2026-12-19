/**
 * AOSMM Media Uploader
 *
 * Development Step 7.5.
 *
 * Features:
 * - React Dropzone integration.
 * - Drag-and-drop media selection.
 * - Native file picker.
 * - Multiple file selection.
 * - Image and video validation.
 * - Duplicate prevention.
 * - Selected media thumbnails.
 * - Individual file removal.
 * - Clear all selected media.
 * - React Hook Form integration.
 *
 * Frontend only.
 * No actual server uploads.
 */

import {
    useCallback,
    useState,
} from "react";

import {
    Box,
    Typography,
    Button,
    Alert,
} from "@mui/material";

import {
    Controller,
    useWatch,
} from "react-hook-form";

import { useDropzone } from "react-dropzone";

// Existing working Material UI icons.
import CloudUploadOutlinedIcon from
    "@mui/icons-material/CloudUploadOutlined";

import CollectionsOutlinedIcon from
    "@mui/icons-material/CollectionsOutlined";

// Existing application branding.
import { colors } from "../../theme/colors";

// Centralized media configuration.
import {
    getMediaRules,
} from "../../constants/mediaConfig";

import {
    DEFAULT_CONTENT_TYPE,
} from "../../constants/contentTypes";

// Reusable media utility functions.
import {
    getFileKey,
    validateMediaFile,
} from "../../utils/mediaUtils";

// Individual media preview card.
import MediaFileCard from "./MediaFileCard";
import MediaLibraryDialog from "../media-library/MediaLibraryDialog";
import useMediaLibraryStore from "../../stores/useMediaLibraryStore";

/* ==============================================
   SECTION 1: REACT HOOK FORM CONNECTION
   ============================================== */

/**
 * Connect the media uploader to our centralized
 * Create Content form.
 */
export default function MediaUploader({
    control,
    getValues,
}) {

    // Observe the currently selected content type.
    const contentType = useWatch({
        control,
        name: "contentType",
    }) ?? DEFAULT_CONTENT_TYPE;

    return (
        <Controller
            name="media"
            control={control}
            render={({ field, fieldState }) => (
                <MediaUploadArea
                    files={field.value ?? []}
                    contentType={contentType}
                    onChange={field.onChange}
                    getCurrentFiles={() =>
                        getValues("media") ?? []
                    }
                    getCurrentContentType={() =>
                        getValues("contentType")
                    }
                    error={fieldState.error}
                />
            )}
        />
    );
}

/* ==============================================
   SECTION 2: MEDIA UPLOAD WORKSPACE
   ============================================== */

function MediaUploadArea({
    files,
    contentType,
    onChange,
    getCurrentFiles,
    getCurrentContentType,
    error,
}) {

    // Store local upload rejection messages.
    const [uploadErrors, setUploadErrors] =
        useState([]);

    // Keep library selection separate from the form until confirmation.
    const [libraryOpen, setLibraryOpen] = useState(false);
    const addFiles = useMediaLibraryStore((state) => state.addFiles);
    const storageError = useMediaLibraryStore(state => state.error);
    const retryStorage = useMediaLibraryStore(state => state.hydrate);

    // Retrieve rules for the current content type.
    const rules = getMediaRules(contentType);

    /* ==========================================
       SECTION 3: FILE SELECTION HANDLER
       ========================================== */

    /**
     * Process selected or dropped files.
     *
     * Accept valid files and display messages
     * for rejected files.
     */
    const handleDrop = useCallback(
        (acceptedFiles, fileRejections) => {

            // Read the latest form values.
            const currentFiles = getCurrentFiles();

            const currentType =
                getCurrentContentType();

            const currentRules =
                getMediaRules(currentType);

            // Preserve existing selected files.
            const nextFiles = [...currentFiles];

            // Track duplicates.
            const existingKeys = new Set(
                currentFiles.map(getFileKey)
            );

            const errors = [];

            // Process files rejected by Dropzone.
            fileRejections.forEach((rejection) => {

                rejection.errors.forEach(
                    (rejectionError) => {

                        errors.push(
                            `${rejection.file.name}: ${rejectionError.message}`
                        );
                    }
                );
            });

            // Process accepted files.
            acceptedFiles.forEach((file) => {

                // Validate individual media rules.
                const validationError =
                    validateMediaFile(
                        file,
                        currentType
                    );

                if (validationError) {
                    errors.push(
                        `${file.name}: ${validationError}`
                    );

                    return;
                }

                // Prevent duplicate files.
                const key = getFileKey(file);

                if (existingKeys.has(key)) {
                    errors.push(
                        `${file.name}: This file is already selected.`
                    );

                    return;
                }

                // Prevent exceeding the file limit.
                if (
                    nextFiles.length >=
                    currentRules.maxFiles
                ) {
                    errors.push(
                        `${file.name}: Maximum of ${currentRules.maxFiles} file(s) allowed.`
                    );

                    return;
                }

                // Add the valid file.
                nextFiles.push(file);

                existingKeys.add(key);
            });

            // Update centralized React Hook Form state.
            if (
                nextFiles.length !==
                currentFiles.length
            ) {
                onChange(nextFiles);
                // Retain accepted uploads in the persistent library.
                addFiles(nextFiles.filter(file=>!file.remote)).catch(()=>{});
            }

            // Display unique rejection messages.
            setUploadErrors([
                ...new Set(errors),
            ]);
        },

        [
            getCurrentFiles,
            getCurrentContentType,
            onChange,
            addFiles,
        ]
    );

    /* ==========================================
       SECTION 4: REACT DROPZONE CONFIGURATION
       ========================================== */

    const {
        getRootProps,
        getInputProps,
        isDragActive,
        isDragReject,
        open,
    } = useDropzone({

        // Restrict supported media formats.
        accept: rules.accept,

        // Allow multiple selections for Post and Story.
        multiple: rules.maxFiles > 1,

        // Use the explicit Upload Files button.
        noClick: true,

        // Prevent keyboard activation on the drop area.
        // The Upload Files button remains accessible.
        noKeyboard: true,

        // Handle selected files.
        onDrop: handleDrop,
    });

    /* ==========================================
       SECTION 5: MEDIA REMOVAL HANDLERS
       ========================================== */

    /**
     * Remove one selected file.
     */
    const handleRemove = (fileKey) => {

        const updatedFiles = getCurrentFiles()
            .filter(
                (file) =>
                    getFileKey(file) !== fileKey
            );

        onChange(updatedFiles);

        setUploadErrors([]);
    };

    /**
     * Remove all selected media.
     */
    const handleClearAll = () => {
        onChange([]);
        setUploadErrors([]);
    };

    // Check whether the maximum file limit is reached.
    const isFull =
        files.length >= rules.maxFiles;

    /* ==========================================
       SECTION 6: MEDIA UPLOADER LAYOUT
       ========================================== */

    return (
        <Box>

            {storageError && <Alert severity="error" action={<Button onClick={retryStorage}>Retry</Button>}>Media library storage failed: {storageError}. Your current form files are retained.</Alert>}
            {/* Media section heading */}
            <Typography
                variant="subtitle2"
                sx={{
                    fontWeight: 600,
                    mb: 1,
                }}
            >
                Media

                {/* Story and Reel require media */}
                {rules.minFiles > 0 && (
                    <Box
                        component="span"
                        sx={{
                            color: colors.status.error,
                            ml: 0.5,
                        }}
                    >
                        *
                    </Box>
                )}
            </Typography>

            {/* ==================================
                DRAG-AND-DROP UPLOAD AREA
                ================================== */}

            <Box
                {...getRootProps({
                    role: "group",
                    "aria-label": "Media upload area",
                })}
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",

                    width: "100%",
                    boxSizing: "border-box",

                    border: "2px dashed",

                    borderColor: isDragReject
                        ? colors.status.error
                        : isDragActive
                            ? colors.brand.gold
                            : colors.border.dark,

                    borderRadius: "12px",

                    bgcolor: isDragActive
                        ? `${colors.brand.gold}12`
                        : colors.background.default,

                    p: {
                        xs: 2,
                        sm: 3,
                    },

                    textAlign: "center",

                    transition:
                        "background-color 180ms ease, " +
                        "border-color 180ms ease",
                }}
            >

                {/* Hidden native file input */}
                <input
                    {...getInputProps({
                        "aria-label":
                            "Select media files",
                    })}
                />

                {/* Existing upload icon */}
                <CloudUploadOutlinedIcon
                    sx={{
                        fontSize: 42,
                        color: colors.brand.goldDark,
                        mb: 1,
                    }}
                />

                {/* Dynamic drag-and-drop heading */}
                <Typography
                    variant="body2"
                    sx={{ fontWeight: 600 }}
                >
                    {isDragReject
                        ? "Unsupported media format"
                        : isDragActive
                            ? "Drop your media here"
                            : "Drag and drop your media here"}
                </Typography>

                {/* Content-specific description */}
                <Typography
                    variant="caption"
                    sx={{
                        color: colors.text.secondary,
                        mt: 0.75,
                    }}
                >
                    {rules.description}
                </Typography>

                {/* File format information */}
                <Typography
                    variant="caption"
                    sx={{
                        color: colors.text.secondary,
                        mt: 0.5,
                    }}
                >
                    {contentType === "reel"
                        ? "MP4, MOV, WEBM — up to 100 MB"
                        : "Images up to 10 MB, videos up to 100 MB"}
                </Typography>

                {/* Upload and Media Library buttons */}
                <Box
                    sx={{
                        display: "flex",

                        flexDirection: {
                            xs: "column",
                            sm: "row",
                        },

                        justifyContent: "center",
                        alignItems: "center",
                        flexWrap: "wrap",

                        width: "100%",
                        gap: 1.5,
                        mt: 2,
                    }}
                >

                    {/* Functional file picker */}
                    <Button
                        type="button"
                        variant="contained"
                        color="primary"
                        size="small"
                        disabled={isFull}
                        onClick={open}
                        startIcon={
                            <CloudUploadOutlinedIcon />
                        }
                        sx={{
                            borderRadius: "8px",
                            textTransform: "none",
                        }}
                    >
                        Upload Files
                    </Button>

                    {/* Open the reusable session media library. */}
                    <Button
                        type="button"
                        variant="outlined"
                        size="small"
                        onClick={() => setLibraryOpen(true)}
                        startIcon={
                            <CollectionsOutlinedIcon />
                        }
                        sx={{
                            borderRadius: "8px",
                            textTransform: "none",
                        }}
                    >
                        Media Library
                    </Button>

                </Box>

                {/* Maximum file limit information */}
                {isFull && (
                    <Typography
                        variant="caption"
                        sx={{
                            color: colors.text.secondary,
                            mt: 1.5,
                        }}
                    >
                        Maximum file limit reached.
                        Remove a file to add another.
                    </Typography>
                )}

            </Box>

            {/* ==================================
                FILE REJECTION MESSAGES
                ================================== */}

            {uploadErrors.length > 0 && (
                <Alert
                    severity="warning"
                    onClose={() => setUploadErrors([])}
                    sx={{
                        mt: 1.5,
                        borderRadius: "8px",
                        overflowWrap: "anywhere",
                    }}
                >
                    <Typography
                        variant="body2"
                        sx={{
                            fontWeight: 600,
                            mb: 0.5,
                        }}
                    >
                        Some files could not be added.
                    </Typography>

                    {uploadErrors.map((message) => (
                        <Typography
                            key={message}
                            variant="caption"
                            sx={{ display: "block" }}
                        >
                            {message}
                        </Typography>
                    ))}
                </Alert>
            )}

            {/* ==================================
                SELECTED MEDIA FILES
                ================================== */}

            {files.length > 0 && (
                <Box sx={{ mt: 2 }}>

                    {/* Selected media header */}
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: 1,
                            mb: 1.5,
                        }}
                    >

                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                            }}
                        >
                            <Typography
                                variant="subtitle2"
                                sx={{ fontWeight: 600 }}
                            >
                                Selected media
                            </Typography>

                            <Typography
                                variant="caption"
                                color="text.secondary"
                            >
                                {files.length}/
                                {rules.maxFiles} files
                            </Typography>
                        </Box>

                        {/* Remove all selected files */}
                        <Button
                            type="button"
                            size="small"
                            color="error"
                            onClick={handleClearAll}
                            sx={{
                                minWidth: 0,
                                px: 1,
                                py: 0.5,
                            }}
                        >
                            Clear all
                        </Button>

                    </Box>

                    {/* Responsive media card grid */}
                    <Box
                        sx={{
                            display: "grid",

                            gridTemplateColumns: {
                                xs: "minmax(0, 1fr)",
                                sm: "repeat(2, minmax(0, 1fr))",
                                xl: "repeat(3, minmax(0, 1fr))",
                            },

                            gap: 1.5,
                        }}
                    >

                        {files.map((file) => (
                            <MediaFileCard
                                key={getFileKey(file)}
                                file={file}
                                onRemove={() =>
                                    handleRemove(
                                        getFileKey(file)
                                    )
                                }
                            />
                        ))}

                    </Box>

                </Box>
            )}

            {/* ==================================
                ZOD FORM VALIDATION MESSAGE
                ================================== */}

            {error?.message && (
                <Typography
                    role="alert"
                    variant="caption"
                    sx={{
                        display: "block",
                        color: colors.status.error,
                        mt: 1,
                        overflowWrap: "anywhere",
                    }}
                >
                    {error.message}
                </Typography>
            )}

            {/* Mount only while open to reset temporary selection on close. */}
            {libraryOpen && (
                <MediaLibraryDialog
                    files={files}
                    contentType={contentType}
                    onClose={() => setLibraryOpen(false)}
                    onAdd={(selected) => {
                        handleDrop(selected, []);
                        setLibraryOpen(false);
                    }}
                />
            )}
        </Box>
    );
}

/**
 * AOSMM Content Title Field
 *
 * Development Step 7.4.
 *
 * Reusable content title input with:
 *
 * - React Hook Form integration.
 * - Required field indicator.
 * - Dynamic character counter.
 * - Validation messages.
 * - Accessible input attributes.
 * - Original AOSMM styling.
 */

// Material UI components.
import {
    Box,
    Typography,
    TextField,
} from "@mui/material";

// React Hook Form field controller.
import { Controller } from "react-hook-form";

// Official application colors.
import { colors } from "../../theme/colors";

// Centralized validation restrictions.
import {
    CONTENT_FORM_LIMITS,
} from "../../constants/contentForm";

/**
 * Content Title Field.
 *
 * Props:
 *
 * control:
 * React Hook Form control object.
 *
 * The Controller component connects the
 * Material UI TextField to our form state.
 */
export default function ContentTitleField({
    control,
}) {

    // Retrieve the centralized maximum title length.
    const maxLength =
        CONTENT_FORM_LIMITS.TITLE_MAX_LENGTH;

    return (
        <Controller

            // Registered form field name.
            name="title"

            // Centralized form control.
            control={control}

            // Render the controlled title input.
            render={({ field, fieldState }) => {

                // Current title value.
                const title = field.value ?? "";

                // Calculate the current character count.
                const characterCount = title.length;

                // Determine whether the field is invalid.
                const hasError = Boolean(
                    fieldState.error
                );

                return (
                    <Box>

                        {/* ==========================
                            SECTION 1: FIELD LABEL
                            ========================== */}

                        <Typography
                            component="label"
                            htmlFor="content-title"
                            variant="subtitle2"
                            sx={{
                                display: "block",
                                fontWeight: 600,
                                mb: 1,
                            }}
                        >
                            Content Title

                            {/* Required field indicator */}
                            <Box
                                component="span"
                                sx={{
                                    color:
                                        colors.status.error,

                                    ml: 0.5,
                                }}
                            >
                                *
                            </Box>

                        </Typography>

                        {/* ==========================
                            SECTION 2: TITLE INPUT
                            ========================== */}

                        <TextField

                            // Accessible field identifier.
                            id="content-title"

                            // React Hook Form field name.
                            name={field.name}

                            // Controlled input value.
                            value={title}

                            // Update centralized form state.
                            onChange={field.onChange}

                            // Register field interaction.
                            onBlur={field.onBlur}

                            // Connect the actual input element
                            // for React Hook Form focus handling.
                            inputRef={field.ref}

                            fullWidth
                            required
                            size="small"

                            // Display validation error styling.
                            error={hasError}

                            placeholder={
                                "Enter a title for your content"
                            }

                            // Native input accessibility.
                            slotProps={{
                                htmlInput: {
                                    "aria-required": true,

                                    "aria-invalid":
                                        hasError,

                                    "aria-describedby":
                                        hasError
                                            ? "content-title-description content-title-counter content-title-error"
                                            : "content-title-description content-title-counter",
                                },
                            }}

                            sx={{
                                "& .MuiOutlinedInput-root": {
                                    borderRadius: "8px",
                                },
                            }}
                        />

                        {/* ==========================
                            SECTION 3: HELPER TEXT
                            AND CHARACTER COUNTER
                            ========================== */}

                        <Box
                            sx={{
                                display: "flex",

                                flexDirection: "row",

                                justifyContent:
                                    "space-between",

                                alignItems: "center",

                                flexWrap: "wrap",

                                gap: 1,

                                mt: 0.75,
                            }}
                        >

                            {/* Supporting description */}
                            <Typography
                                id="content-title-description"
                                variant="caption"
                                sx={{
                                    color:
                                        colors.text.secondary,
                                }}
                            >
                                Used internally to organize
                                your content.
                            </Typography>

                            {/* Dynamic character counter */}
                            <Typography
                                id="content-title-counter"
                                variant="caption"
                                sx={{
                                    whiteSpace: "nowrap",

                                    color:
                                        characterCount >
                                        maxLength

                                            ? colors.status.error

                                            : colors.text.secondary,
                                }}
                            >
                                {characterCount}/{maxLength}
                            </Typography>

                        </Box>

                        {/* ==========================
                            SECTION 4: VALIDATION ERROR
                            ========================== */}

                        {hasError && (
                            <Typography
                                id="content-title-error"
                                role="alert"
                                variant="caption"
                                sx={{
                                    display: "block",

                                    color:
                                        colors.status.error,

                                    mt: 0.75,
                                }}
                            >
                                {fieldState.error.message}
                            </Typography>
                        )}

                    </Box>
                );
            }}
        />
    );
}
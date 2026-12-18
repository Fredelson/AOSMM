/** Step 7.7: controlled manual caption editor. */
import { Controller } from "react-hook-form";
import { TextField } from "@mui/material";
import { CONTENT_FORM_LIMITS } from "../../constants/contentForm";

export default function CaptionField({ control }) {
    return (
        <Controller
            name="caption"
            control={control}
            render={({ field: { ref, ...field }, fieldState }) => (
                <TextField
                    {...field}
                    inputRef={ref}
                    value={field.value ?? ""}
                    fullWidth
                    multiline
                    minRows={5}
                    error={Boolean(fieldState.error)}
                    helperText={fieldState.error?.message}
                    placeholder="Write an engaging caption for your post..."
                    slotProps={{ htmlInput: {
                        "aria-label": "Content caption",
                        maxLength: CONTENT_FORM_LIMITS.CAPTION_MAX_LENGTH,
                    } }}
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "8px" } }}
                />
            )}
        />
    );
}

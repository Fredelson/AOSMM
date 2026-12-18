/**
 * AOSMM Create Content Form Hook
 *
 * Development Step 7.4.
 *
 * Centralized form management for the
 * Create Content wizard.
 *
 * Responsibilities:
 *
 * - Initialize default form values.
 * - Connect React Hook Form with Zod.
 * - Validate form values.
 * - Preserve form values between steps.
 * - Expose reusable form methods.
 *
 * Frontend only.
 */

// React Hook Form.
import { useForm } from "react-hook-form";

// Connect Zod with React Hook Form.
import { zodResolver } from "@hookform/resolvers/zod";

// Create Content validation schema.
import {
    createContentSchema,
} from "../schemas/createContentSchema";

// Default form values.
import {
    DEFAULT_CONTENT_FORM_VALUES,
} from "../constants/contentForm";

/**
 * Initialize and return the Create Content form.
 *
 * This hook will be reused by the main
 * CreateContentPage component.
 */
export default function useCreateContentForm(calendarDate = "") {

    // Initialize centralized form management.
    const form = useForm({

        /**
         * Use Zod as the validation resolver.
         */
        resolver: zodResolver(
            createContentSchema
        ),

        /**
         * Initialize a new form using
         * centralized default values.
         *
         * Create a new object to avoid modifying
         * the original default configuration.
         */
        defaultValues: {
            ...DEFAULT_CONTENT_FORM_VALUES,
            scheduleDate: calendarDate,
        },

        /**
         * Validate when input values change.
         *
         * This allows the Next Step button
         * to react immediately to valid or
         * invalid content title values.
         */
        mode: "onChange",

        /**
         * Revalidate fields when changed.
         */
        reValidateMode: "onChange",

        /**
         * Preserve registered form values
         * when components are unmounted.
         *
         * Useful for future wizard development.
         */
        shouldUnregister: false,

        /**
         * Automatically focus invalid fields
         * when supported by the form submission
         * or validation operation.
         */
        shouldFocusError: true,
    });

    // Expose React Hook Form methods and state.
    return form;
}

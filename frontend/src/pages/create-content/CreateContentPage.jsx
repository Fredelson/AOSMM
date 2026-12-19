/**
 * AOSMM Create Content Page
 *
 * Main content creation wizard.
 *
 * Step 7.1:
 * - Page foundation.
 * - Content editor layout.
 * - Live preview foundation.
 * - Wizard stepper.
 * - Bottom action bar.
 *
 * Step 7.2:
 * - Dynamic wizard navigation.
 * - Platform and scheduling foundations.
 * - Preserve mounted wizard components.
 *
 * Step 7.3:
 * - Interactive content type selection.
 *
 * Step 7.4:
 * - React Hook Form integration.
 * - Zod validation.
 * - Functional content title.
 *
 * Step 7.5:
 * - Functional media selection.
 * - Centralized media form state.
 * - Media validation.
 * - Preserve selected media between steps.
 *
 * Frontend only.
 * No backend or external API integration.
 */

// React state and navigation lock.
import {
    useState,
    useRef,
    useEffect,
} from "react";

// Material UI layout component.
import { Box, Button, Paper, Typography } from "@mui/material";
import { useLocation } from "react-router-dom";
import { dubaiToday } from "../../utils/scheduleUtils";
import { useWatch } from "react-hook-form";
import { contentStepSchema, platformStepSchema, createContentSchema } from "../../schemas/createContentSchema";

import { toast } from "react-toastify";
import usePostStore from "../../stores/usePostStore";
import PostReviewDialog from "../../components/create-content/PostReviewDialog";
import { validateSchedule } from "../../utils/scheduleUtils";
import { DEFAULT_CONTENT_FORM_VALUES } from "../../constants/contentForm";
// Existing wizard components.
import ContentStepper from
    "../../components/create-content/ContentStepper";

import ContentEditor from
    "../../components/create-content/ContentEditor";

import ContentPreview from
    "../../components/create-content/ContentPreview";

import ContentActionBar from
    "../../components/create-content/ContentActionBar";

import PlatformSelection from
    "../../components/create-content/PlatformSelection";

import ScheduleContent from
    "../../components/create-content/ScheduleContent";

// Existing centralized form hook.
import useCreateContentForm from
    "../../hooks/useCreateContentForm";

/**
 * Wizard step definitions.
 */
const WIZARD_STEPS = {
    CONTENT: 0,
    PLATFORMS: 1,
    SCHEDULE: 2,
};

// Total number of wizard steps.
const TOTAL_STEPS = 3;

/**
 * Fields belonging to the Content step.
 *
 * Future steps can extend this list
 * with caption validation.
 */
const CONTENT_STEP_FIELDS = [
    "contentType",
    "title",
    "caption", // Validate caption before advancing.
    "media",
];

/**
 * Main Create Content page.
 */
export default function CreateContentPage() {

    /* ==========================================
       SECTION 1: WIZARD STATE
       ========================================== */

    // Start the wizard on the Content step.
    const [activeStep, setActiveStep] = useState(
        WIZARD_STEPS.CONTENT
    );

    // Prevent repeated Next Step clicks.
    const navigationLock = useRef(false);

    // Track navigation validation progress.
    const [isNavigating, setIsNavigating] =
        useState(false);

    /* ==========================================
       SECTION 2: CENTRALIZED FORM STATE
       ========================================== */

    /**
     * The form currently manages:
     *
     * - contentType
     * - title
     * - media
     *
     * All selected files are stored locally
     * as browser File objects.
     */
    // Calendar navigation may seed a future Dubai date, never a past date.
    const navigationState = useLocation().state;
    const [openAssistantInitially, setOpenAssistantInitially] = useState(() => navigationState?.mode === "ai");
    const requestedDate = navigationState?.calendarDate;
    const calendarDate = typeof requestedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate >= dubaiToday() ? requestedDate : "";
    const {
        control,
        trigger,
        getValues,
        reset,
        setValue,

        formState: {
            isValidating,
        },
    } = useCreateContentForm(calendarDate);

    // Persist drafts and approval requests locally; lock asynchronous writes.
    const posts = usePostStore(state => state.posts);
    const load = usePostStore(state => state.load);
    const save = usePostStore(state => state.save);
    useEffect(()=>{if(typeof navigationState?.campaign==="string")setValue("campaign",navigationState.campaign.slice(0,100));},[navigationState,setValue]);
    const [draftRecord, setDraftRecord] = useState(null);
    const [busy, setBusy] = useState(false);
    const [review, setReview] = useState(null);
    const [ready, setReady] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        let active = true;
        load().then(() => { if (active) setReady(true); }).catch(() => { if (active) toast.error("Unable to load shared posts. Refresh to retry."); });
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => { active = false; clearInterval(timer); };
    }, [load]);
    const persist = async (status, snapshot) => {
        if (navigationLock.current || !ready) return;
        navigationLock.current = true;
        setBusy(true);
        try {
            const post = await save(snapshot, status, draftRecord);
            if (status === "draft") {
                setDraftRecord(post);
                toast.success("Draft saved.");
            } else {
                setReview(null);
                setDraftRecord(null);
                reset({ ...DEFAULT_CONTENT_FORM_VALUES, media: [], platforms: [] });
                setActiveStep(WIZARD_STEPS.CONTENT);
                toast.success("Submitted for administrator approval. Nothing published.");
            }
        } catch (error) {
            toast.error(error.message || "Unable to save content.");
        } finally { navigationLock.current = false; setBusy(false); }
    };
    const openReview = () => {
        const result = createContentSchema.safeParse(getValues());
        if (!result.success) { toast.error(result.error.issues[0].message); return; }
        setReview(result.data);
    };
    const restoreDraft = post => {
        if (navigationLock.current) return;
        if (!window.confirm("Replace the current editor with this saved draft? Unsaved changes will be lost.")) return;
        reset({...DEFAULT_CONTENT_FORM_VALUES,...post.values});
        setDraftRecord(post);
        setActiveStep(WIZARD_STEPS.CONTENT);
        toast.success("Draft restored.");
    };

    // Subscribe to form changes and validate only the current wizard stage.
    const values = useWatch({ control });
    const contentValid = contentStepSchema.safeParse(values).success;
    const platformsValid = platformStepSchema.safeParse(values).success;

    /* ==========================================
       SECTION 3: WIZARD NAVIGATION
       ========================================== */

    /**
     * Navigate to the next wizard step.
     *
     * Validate all Content fields before
     * allowing navigation to Platforms.
     */
    const handleNext = async () => {

        // Prevent repeated navigation requests.
        if (navigationLock.current) {
            return;
        }

        // Prevent navigation beyond Schedule.
        if (
            activeStep >= WIZARD_STEPS.SCHEDULE
        ) {
            return;
        }

        navigationLock.current = true;

        setIsNavigating(true);

        try {

            // Validate the Content step.
            if (
                activeStep === WIZARD_STEPS.CONTENT
            ) {
                const isContentValid = await trigger(
                    CONTENT_STEP_FIELDS,
                    {
                        shouldFocus: true,
                    }
                );

                // Do not proceed with invalid media
                // or invalid content title.
                if (!isContentValid) {
                    return;
                }
            }

            // Validate both content and platforms before scheduling.
            if (activeStep === WIZARD_STEPS.PLATFORMS) {
                const valid = await trigger([...CONTENT_STEP_FIELDS, "platforms"], { shouldFocus: true });
                if (!valid) return;
            }

            // Advance to the next step.
            setActiveStep((previousStep) =>
                Math.min(
                    previousStep + 1,
                    TOTAL_STEPS - 1
                )
            );

        } finally {

            // Always release the navigation lock.
            navigationLock.current = false;

            setIsNavigating(false);
        }
    };

    /**
     * Navigate to the previous wizard step.
     */
    const handleBack = () => {

        if (navigationLock.current) {
            return;
        }

        setActiveStep((previousStep) =>
            Math.max(
                previousStep - 1,
                WIZARD_STEPS.CONTENT
            )
        );
    };

    /* ==========================================
       SECTION 4: NAVIGATION PERMISSIONS
       ========================================== */

    /**
     * Content:
     * Requires valid content type, title and media.
     *
     * Platforms:
     * Requires valid content and eligible selected platforms.
     *
     * Schedule:
     * Finish remains disabled.
     */
    const canProceed = !busy && !isNavigating && !isValidating && (
        activeStep === WIZARD_STEPS.CONTENT ? contentValid :
        activeStep === WIZARD_STEPS.PLATFORMS && platformsValid
    );

    /* ==========================================
       SECTION 5: PAGE LAYOUT
       ========================================== */

    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: "column",

                gap: {
                    xs: 2,
                    md: 3,
                },

                width: "100%",
                minWidth: 0,
                pb: 2,
            }}
        >

            {/* Local draft access alongside the dedicated Manage Posts module. */}
            <Paper variant="outlined" sx={{ p: 2, borderRadius: "12px" }}>
                <Typography variant="subtitle2">Shared drafts and approval requests</Typography>
                <Typography variant="body2">{posts.filter(p => p.status === "pendingApproval").length} pending approval</Typography>
                {posts.filter(p => p.status === "draft" && p.canEdit!==false).map(post => <Box key={post.id} sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, mt: 1 }}>
                    <Typography sx={{ overflowWrap: "anywhere" }}>{post.values.title || "Untitled draft"}</Typography>
                    <Button disabled={busy || isNavigating} onClick={() => restoreDraft(post)}>Restore draft</Button>
                </Box>)}
                <Button disabled={busy || isNavigating} onClick={() => {
                    if (!window.confirm("Start a new post? Unsaved changes will be lost.")) return;
                    reset({ ...DEFAULT_CONTENT_FORM_VALUES, media: [], platforms: [] });
                    setDraftRecord(null); setActiveStep(WIZARD_STEPS.CONTENT);
                }}>New content</Button>
            </Paper>
            {/* Existing wizard step indicator */}
            <ContentStepper
                activeStep={activeStep}
            />

            {/* ======================================
                MAIN CONTENT WORKSPACE

                Preserve the approved responsive
                editor and preview column layout.
                ====================================== */}

            <Box
                sx={{
                    display: "grid",

                    gridTemplateColumns: {
                        xs: "minmax(0, 1fr)",
                        lg: "minmax(0, 1.65fr) minmax(0, 1fr)",
                    },

                    gap: {
                        xs: 2,
                        md: 3,
                    },

                    alignItems: "start",
                    minWidth: 0,
                }}
            >

                {/* ==================================
                    LEFT COLUMN: WIZARD CONTENT

                    All wizard steps remain mounted.
                    Selected media is preserved.
                    ================================== */}

                <Box sx={{ minWidth: 0 }}>

                    {/* STEP 1: CONTENT */}
                    <Box
                        hidden={
                            activeStep !==
                            WIZARD_STEPS.CONTENT
                        }

                        sx={{
                            display:
                                activeStep ===
                                WIZARD_STEPS.CONTENT
                                    ? "block"
                                    : "none",
                        }}
                    >

                        {/* Pass centralized form methods
                            to the content editor. */}

                        <ContentEditor
                            initialAssistantOpen={openAssistantInitially}
                            onAssistantClose={() => setOpenAssistantInitially(false)}
                            control={control}
                            trigger={trigger}
                            getValues={getValues}
                        />

                    </Box>

                    {/* STEP 2: PLATFORMS */}
                    <Box
                        hidden={
                            activeStep !==
                            WIZARD_STEPS.PLATFORMS
                        }

                        sx={{
                            display:
                                activeStep ===
                                WIZARD_STEPS.PLATFORMS
                                    ? "block"
                                    : "none",
                        }}
                    >
                        <PlatformSelection control={control} />
                    </Box>

                    {/* STEP 3: SCHEDULE */}
                    <Box
                        hidden={
                            activeStep !==
                            WIZARD_STEPS.SCHEDULE
                        }

                        sx={{
                            display:
                                activeStep ===
                                WIZARD_STEPS.SCHEDULE
                                    ? "block"
                                    : "none",
                        }}
                    >
                        <ScheduleContent control={control} />
                    </Box>

                </Box>

                {/* ==================================
                    RIGHT COLUMN: LIVE PREVIEW

                    Retain the existing preview.
                    Step 7.10: observe the centralized form.
                    ================================== */}

                <Box
                    sx={{
                        minWidth: 0,

                        position: {
                            xs: "static",
                            lg: "sticky",
                        },

                        top: 16,
                    }}
                >
                    <ContentPreview control={control} />
                </Box>

            </Box>

            {/* ======================================
                BOTTOM ACTION BAR

                Next Step now requires valid media
                according to the selected content type.
                ====================================== */}

            <ContentActionBar
                activeStep={activeStep}
                totalSteps={TOTAL_STEPS}
                onBack={handleBack}
                onNext={handleNext}
                canProceed={canProceed}
                onSaveDraft={ready && !busy && !isNavigating ? () => persist("draft", getValues()) : undefined}
                onFinish={openReview}
                canFinish={ready && !busy && !isNavigating && !isValidating && createContentSchema.safeParse(values).success && !validateSchedule(values, now)}
            />
            <PostReviewDialog values={review} busy={busy} onClose={() => setReview(null)} onConfirm={() => persist("pendingApproval", review)} />
        </Box>
    );
}

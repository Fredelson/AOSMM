/** Step 8.13: responsive Calendar refinements; existing data workflow retained. */
/** Step 8.8: FullCalendar month, week and day engine with the approved Monday-first layout. */
import { useEffect, useRef } from "react";
import { Paper } from "@mui/material";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import CalendarEventCard from "./CalendarEventCard";
import { colors } from "../../theme/colors";

// Keep plugin references stable across renders.
const plugins = [dayGridPlugin, timeGridPlugin, interactionPlugin];
// FullCalendar invokes this clock callback outside React rendering.
const dubaiClock = () => new Date(Date.now() + 4 * 3600000);
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const views = { month: "dayGridMonth", week: "timeGridWeek", day: "timeGridDay" };

export default function CalendarGrid({ view, selected, onSelect, events, onPostClick, onReschedule, busy }) {
    const calendarRef = useRef(null);
    const engineView = views[view];

    // Synchronize the engine with the selected date and active toolbar view.
    useEffect(() => {
        const api = calendarRef.current?.getApi();
        if (!api) return;
        if (api.view.type !== engineView) api.changeView(engineView, selected);
        else if (api.getDate().toISOString().slice(0, 10) !== selected) api.gotoDate(selected);
    }, [engineView, selected]);

    return (
        <Paper variant="outlined" sx={{
            borderRadius: "14px", overflowX: "auto", minWidth: 0, maxWidth: "100%",
            "--fc-border-color": colors.border.light,
            "--fc-page-bg-color": "#FFFFFF",
            "--fc-today-bg-color": "transparent",
            "& .fc": { fontFamily: "inherit", color: colors.text.primary, minWidth: view === "day" ? 0 : view === "week" ? 680 : 560 },
            "& .fc-scrollgrid": { border: 0 },
            "& .fc-col-header-cell-cushion": { py: 2, fontWeight: 700, fontSize: { xs: 11, sm: 14 } },
            "& .fc-daygrid-day-frame": { minHeight: { xs: 65, sm: 105, xl: 120 } },
            "& .fc-daygrid-day-top": { flexDirection: "row" },
            "& .fc-daygrid-day-number": { p: 1, fontSize: { xs: 12, sm: 15 } },
            "& .fc-daygrid-day": { cursor: "pointer" },
            "& .fc-day-other .fc-daygrid-day-top": { opacity: 0.5 },
            "& .aosmm-selected .fc-daygrid-day-frame": { outline: `2px solid ${colors.brand.gold}`, outlineOffset: "-2px", borderRadius: "8px", backgroundColor: "#FFFBEB" },
            // FullCalendar dims events on non-current dates by default; retain original flyer colors.
            "& .fc-day-other .fc-daygrid-event": { opacity: 1 },
            "& .aosmm-selected .fc-daygrid-day-number button": { backgroundColor: "#D4AF37 !important", color: "#0B1D36 !important", borderRadius: "50%", minWidth: 26, minHeight: 26, fontWeight: 700 },
            "& .fc-daygrid-day-number button:focus-visible": { outline: "2px solid #0B1D36" },
            // Keep custom cards inside their columns and let FullCalendar handle overflow.
            "& .fc-daygrid-event": { display: "block", whiteSpace: "normal", border: 0, background: "transparent", minWidth: 0 },
            "& .fc-event-main": { padding: 0, minWidth: 0, height: "100%" },
            "& .fc-timegrid-event": { border: 0, background: "transparent", overflow: "hidden" },
            "& .fc-event": { cursor: "pointer" },
            "& .fc-daygrid-event-harness": { minWidth: 0 },
            "& .fc-daygrid-more-link": { fontSize: 11, color: colors.brand.goldDark },
            "& .fc-timegrid-slot": { height: 44 },
            "& .fc-timegrid-slot-label-cushion": { fontSize: 12 },
            "& .fc-timegrid-col.aosmm-selected": { backgroundColor: "#FFFBEB" },
            "& .fc-daygrid-day-number:focus-visible": { outline: `2px solid ${colors.brand.gold}` },
        }}>
            <FullCalendar
                ref={calendarRef}
                plugins={plugins}
                initialView={engineView}
                initialDate={selected}
                headerToolbar={false}
                firstDay={1}
                fixedWeekCount={false}
                showNonCurrentDates
                height={view === "month" ? "auto" : 650}
                // Keep the current time indicator aligned with Dubai wall-clock coordinates.
                nowIndicator
                timeZone="UTC"
                now={dubaiClock}
                dayHeaderContent={({ date, text }) => view === "month" ? weekdays[date.getUTCDay()] : text}
                slotDuration="01:00:00"
                slotLabelFormat={{ hour: "numeric", minute: "2-digit", hour12: true }}
                eventTimeFormat={{ hour: "numeric", minute: "2-digit", hour12: true }}
                scrollTime="08:00:00"
                allDaySlot={false}
                // UTC is a wall-clock coordinate here, not a real publishing timestamp.
                dayCellClassNames={({ date }) => date.toISOString().slice(0, 10) === selected ? ["aosmm-selected"] : []}
                dateClick={({ dateStr }) => onSelect(dateStr.slice(0, 10))}
                dayCellContent={({ date, dayNumberText }) => (
                    <button type="button" aria-label={`Select ${date.toISOString().slice(0, 10)}`} aria-pressed={date.toISOString().slice(0, 10) === selected}
                        onClick={(event) => { event.stopPropagation(); onSelect(date.toISOString().slice(0, 10)); }}
                        style={{ border: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer", padding: 0 }}>
                        {dayNumberText}
                    </button>
                )}
                // Render one visual card per saved post, including multi-platform posts.
                eventDisplay="block"
                dayMaxEvents={1}
                moreLinkClick="popover"
                eventContent={(info) => <CalendarEventCard info={info} compact={view !== "month"}/>}
                // Open details without changing the selected date or saved record.
                eventClick={({ event, jsEvent }) => {
                    jsEvent.preventDefault();
                    onPostClick(event.extendedProps.postId);
                }}
                eventInteractive={true}
                eventMinHeight={48}
                events={events}
                editable={!busy}
                eventStartEditable={!busy}
                eventDurationEditable={false}
                eventAllow={(_, event) => !busy && ["draft", "pendingApproval", "approved", "scheduled"].includes(event.extendedProps.status)}
                // Immediately restore the visual position until persistence succeeds.
                eventDrop={info => {
                    const oldStart = info.oldEvent.start?.toISOString();
                    const newStart = info.event.start?.toISOString();
                    const id = info.event.extendedProps.postId;
                    info.revert();
                    if (oldStart && newStart) onReschedule(id, newStart.slice(0, 10), (view === "month" ? oldStart : newStart).slice(11, 16));
                }}
            />
        </Paper>
    );
}

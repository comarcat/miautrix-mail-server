import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarEvent, Contact, DirectoryParticipant, MailboxAccount, Subscription } from '../types';
import { webmailClient } from './WebmailApiClient';
import { SchedulingActivitiesDialog } from './SchedulingActivitiesDialog';
import { CalendarEventDialog } from './CalendarEventDialog';
import { CalendarRsvpDialog } from './CalendarRsvpDialog';
import { CalendarEventContextMenu } from './CalendarEventContextMenu';
import { WORK_HOURS_CHANGED_EVENT, readWorkHours } from './workHours';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useI18n } from '../i18n';
import { Checkbox, Select } from './ui';

interface CalendarViewProps {
  events: CalendarEvent[];
  onEventsChanged: (events: CalendarEvent[]) => void;
  currentUserEmail?: string;
  currentUserId?: string;
  currentUserRoles?: string[];
  contacts?: Contact[];
  mailboxAccounts?: MailboxAccount[];
  initialView?: ViewMode;
  initialDate?: Date;
  previewData?: { directory: DirectoryParticipant[]; subscriptions: Subscription[] };
}

// Working hours are a display preference: the grid always draws all 24 hours so an
// out-of-hours meeting stays visible and bookable, and the hours outside the window
// are only dimmed.

type ViewMode = 'month' | 'week' | 'day' | 'agenda';

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

// The time grid is drawn in 30-minute slots: two per hour, one per drag-stop.
const SLOTS_PER_HOUR = 2;
const SLOT_MINUTES = 30;
const SLOT_HEIGHT = 36;
const HALVES = Array.from({ length: SLOTS_PER_HOUR }, (_, i) => i);

// The start of a slot on a given day.
const slotStart = (day: Date, slot: number): Date => {
  const d = new Date(day);
  d.setHours(Math.floor(slot / SLOTS_PER_HOUR), (slot % SLOTS_PER_HOUR) * SLOT_MINUTES, 0, 0);
  return d;
};

// Format a Date as a datetime-local string (local time, minute precision).
const toLocalInput = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const startOfWeek = (d: Date): Date => {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
};

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  onEventsChanged,
  currentUserEmail = '',
  currentUserId = '',
  currentUserRoles = [],
  contacts = [],
  mailboxAccounts = [],
  initialView = 'week',
  initialDate,
  previewData,
}) => {
  const { t, language } = useI18n();
  const locale = language === 'es' ? 'es-ES' : 'en-US';
  const [anchorDate, setAnchorDate] = useState(() => initialDate ? new Date(initialDate) : new Date());
  const [viewMode, setViewMode] = useState<ViewMode>(initialView);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogStart, setDialogStart] = useState('');
  const [dialogEnd, setDialogEnd] = useState('');
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [selectedEventRect, setSelectedEventRect] = useState<DOMRect | null>(null);
  const [rsvpEvent, setRsvpEvent] = useState<CalendarEvent | null>(null);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState<{ day: Date; anchor: number; focus: number } | null>(null);

  const [directory, setDirectory] = useState<DirectoryParticipant[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [hiddenCalendars, setHiddenCalendars] = useState<Set<string>>(new Set());

  const [tooltip, setTooltip] = useState<{ x: number; y: number; event: CalendarEvent } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; event: CalendarEvent } | null>(null);
  const [workHours, setWorkHours] = useState(readWorkHours);

  const gridRef = useRef<HTMLDivElement | null>(null);

  const isOwnerOrAdmin = currentUserRoles.includes('owner') || currentUserRoles.includes('admin');

  const loadSidebar = useCallback(async () => {
    if (previewData) {
      setDirectory(previewData.directory);
      setSubscriptions(previewData.subscriptions);
      return;
    }
    try {
      const [dir, subs] = await Promise.all([
        webmailClient.getDirectoryParticipants(),
        webmailClient.getSubscriptions(),
      ]);
      setDirectory(dir.data);
      setSubscriptions(subs.data);
    } catch {
      /* sidebar is best-effort */
    }
  }, [previewData]);

  useEffect(() => {
    void loadSidebar();
  }, [loadSidebar]);

  // Working hours live in Settings & Rules; the settings page dispatches this event
  // rather than the calendar polling localStorage.
  useEffect(() => {
    const onWorkHoursChanged = () => setWorkHours(readWorkHours());
    window.addEventListener(WORK_HOURS_CHANGED_EVENT, onWorkHoursChanged);
    return () => window.removeEventListener(WORK_HOURS_CHANGED_EVENT, onWorkHoursChanged);
  }, []);

  // Bring the work-start hour to the top of the grid. The slot is SLOT_HEIGHT tall,
  // and slot 0 begins after the sticky day header.
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    el.scrollTop = workHours.start * SLOT_HEIGHT;
  }, [viewMode, workHours.start]);

  const reloadEvents = async () => {
    const res = await webmailClient.getCalendarEvents();
    onEventsChanged(res.data);
  };

  const openDialog = (start: Date, end: Date) => {
    setEditingEvent(null);
    setDialogStart(toLocalInput(start));
    setDialogEnd(toLocalInput(end));
    setDialogOpen(true);
  };

  const selectEvent = (event: CalendarEvent, element?: HTMLElement) => {
    setSelectedEvent(event);
    setSelectedEventRect(element?.getBoundingClientRect() ?? null);
  };

  // Editing reuses the scheduling dialog in edit mode: same fields, same resource
  // booking path, but it PUTs the existing event instead of creating a new one.
  const openEditDialog = (event: CalendarEvent) => {
    setEditingEvent(event);
    setDialogStart(toLocalInput(new Date(event.startTime)));
    setDialogEnd(toLocalInput(new Date(event.endTime)));
    setSelectedEvent(null);
    setContextMenu(null);
    setDialogOpen(true);
  };

  const handleResendInvitations = async (event: CalendarEvent) => {
    setContextMenu(null);
    try {
      await webmailClient.resendInvitations(event.id);
      await reloadEvents();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to resend invitations.');
    }
  };

  const openDayCell = (date: Date) => {
    const start = new Date(date);
    start.setHours(9, 0, 0, 0);
    const end = new Date(start);
    end.setHours(10, 0, 0, 0);
    openDialog(start, end);
  };

  const renderMiniMonth = () => {
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const firstOffset = (first.getDay() + 6) % 7;
    const monthDays = Array.from({ length: 42 }, (_, index) => new Date(first.getFullYear(), first.getMonth(), index - firstOffset + 1));
    const displayedMonth = anchorDate.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    return <section aria-label={t('calendar.miniMonth')} className="flex flex-col gap-gutter-sm rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-lowest p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
      <div className="flex items-center justify-between"><h2 className="font-label !text-label-md text-light-on-surface dark:text-dark-on-surface">{displayedMonth}</h2><div className="flex"><button type="button" aria-label={t('calendar.previousMonth')} className="rounded p-1 text-light-on-surface-variant hover:bg-light-surface-container dark:bg-dark-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container" onClick={() => setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1))}><ChevronLeft size={16} /></button><button type="button" aria-label={t('calendar.nextMonth')} className="rounded p-1 text-light-on-surface-variant hover:bg-light-surface-container dark:bg-dark-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container" onClick={() => setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1))}><ChevronRight size={16} /></button></div></div>
      <div className="grid grid-cols-7 text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{WEEKDAYS.map((day) => <span key={day}>{t(`calendar.weekday.${day}`)}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1 text-center">{monthDays.map((day, index) => { const inMonth = day.getMonth() === anchorDate.getMonth(); const selected = sameDay(day, anchorDate); return <button key={`${day.toISOString()}-${index}`} type="button" aria-label={day.toLocaleDateString(locale, { dateStyle: 'full' })} aria-pressed={selected} onClick={() => setAnchorDate(day)} className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full font-mono text-mono-sm tabular-nums ${selected ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary' : inMonth ? 'text-light-on-surface hover:bg-light-surface-container dark:bg-dark-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container' : 'text-light-on-surface-variant/50 dark:text-dark-on-surface-variant/50'}`}>{day.getDate()}</button>; })}</div>
    </section>;
  };

  const renderWeekStrip = () => {
    const start = startOfWeek(anchorDate);
    return <div className="grid grid-cols-7 gap-gutter-xs text-center lg:hidden">{Array.from({ length: 7 }, (_, index) => { const day = new Date(start); day.setDate(start.getDate() + index); const selected = sameDay(day, anchorDate); const inMonth = day.getMonth() === anchorDate.getMonth(); return <button key={day.toISOString()} type="button" aria-label={day.toLocaleDateString(locale, { dateStyle: 'full' })} aria-pressed={selected} onClick={() => setAnchorDate(day)} className={`flex flex-col items-center rounded py-gutter-xs font-mono text-mono-sm tabular-nums ${selected ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary' : inMonth ? 'text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}><span className="font-label text-label-sm">{t(`calendar.weekday.${WEEKDAYS[index]}`)}</span><span>{day.getDate()}</span></button>; })}</div>;
  };

  // A drag runs from pointer-down to pointer-up. A plain click is a drag of zero
  // length, which is a 30-minute meeting — the smallest slot the grid draws.
  const beginDrag = (day: Date, slot: number) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // Release the implicit touch capture so pointer-enter keeps firing on the cells
    // the finger actually passes over.
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDrag({ day, anchor: slot, focus: slot });
  };

  const extendDrag = (day: Date, slot: number) => () => {
    if (!drag || !sameDay(day, drag.day)) return;
    if (drag.focus !== slot) setDrag({ ...drag, focus: slot });
  };

  const selectionBounds = (day: Date): { from: number; to: number } | null => {
    if (!drag || !sameDay(day, drag.day)) return null;
    return { from: Math.min(drag.anchor, drag.focus), to: Math.max(drag.anchor, drag.focus) };
  };

  useEffect(() => {
    if (!drag) return;
    const finish = () => {
      const from = Math.min(drag.anchor, drag.focus);
      const to = Math.max(drag.anchor, drag.focus);
      setDrag(null);
      openDialog(slotStart(drag.day, from), slotStart(drag.day, to + 1));
    };
    const cancel = () => setDrag(null);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', cancel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag]);

  const shift = (delta: number) => {
    const next = new Date(anchorDate);
    if (viewMode === 'month') next.setMonth(next.getMonth() + delta);
    else if (viewMode === 'week' || viewMode === 'agenda') next.setDate(next.getDate() + delta * 7);
    else next.setDate(next.getDate() + delta);
    setAnchorDate(next);
  };

  const headerLabel = useMemo(() => {
    if (viewMode === 'month') {
      return anchorDate.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    }
    if (viewMode === 'week' || viewMode === 'agenda') {
      const s = startOfWeek(anchorDate);
      const e = new Date(s);
      e.setDate(s.getDate() + 6);
      return `${s.toLocaleDateString(locale, { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    return anchorDate.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }, [anchorDate, viewMode, locale]);

  const eventsOn = (date: Date) =>
    events
      .filter((e) => {
        const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const dayEnd = new Date(dayStart);
        dayEnd.setDate(dayEnd.getDate() + 1);
        const eventStart = new Date(e.startTime);
        const eventEnd = new Date(e.endTime);
        if (eventStart >= dayEnd || eventEnd <= dayStart) return false;
        const isOwnEvent = e.isOwn !== false;
        if (!isOwnEvent && e.organizer && hiddenCalendars.has(e.organizer)) return false;

        // Filter out service account/resource calendars, but never hide the user's own invited/accepted copy.
        const participant = directory.find(d => d.email === e.organizer);
        if (!isOwnEvent && participant && participant.kind === 'resource') return false;

        return true;
      })
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const eventLayoutsForDay = (date: Date) => {
    const entries = eventsOn(date).map((event) => {
      const start = new Date(event.startTime);
      const end = new Date(event.endTime);
      const startMinutes = start.getHours() * 60 + start.getMinutes();
      const endMinutes = Math.max(startMinutes + 1, Math.min(24 * 60, end.getHours() * 60 + end.getMinutes()));
      return { event, startMinutes, endMinutes, lane: 0 };
    });
    const active: typeof entries = [];
    let laneCount = 1;
    for (const entry of entries) {
      for (let index = active.length - 1; index >= 0; index -= 1) {
        if (active[index].endMinutes <= entry.startMinutes) active.splice(index, 1);
      }
      const occupied = new Set(active.map((item) => item.lane));
      while (occupied.has(entry.lane)) entry.lane += 1;
      active.push(entry);
      laneCount = Math.max(laneCount, entry.lane + 1);
    }
    return entries.map((entry) => ({ ...entry, laneCount }));
  };

  const handleDelete = async (event: CalendarEvent) => {
    setContextMenu(null);
    try {
      await webmailClient.deleteCalendarEvent(event.id);
      setSelectedEvent(null);
      await reloadEvents();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to delete activity.');
    }
  };

  const handleAcceptProposal = async (event: CalendarEvent, attendeeId: string) => {
    try {
      await webmailClient.acceptRescheduleProposal(event.id, attendeeId);
      setSelectedEvent(null);
      await reloadEvents();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to accept proposal.');
    }
  };

  const handleDeclineProposal = async (event: CalendarEvent, attendeeId: string) => {
    try {
      await webmailClient.declineRescheduleProposal(event.id, attendeeId);
      setSelectedEvent(null);
      await reloadEvents();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to decline proposal.');
    }
  };

  const handleRsvp = async (event: CalendarEvent, response: string, note?: string, proposedStartTime?: string, proposedEndTime?: string) => {
    try {
      await webmailClient.rsvpEvent(event.id, {
        response,
        note,
        proposed_start_time: proposedStartTime,
        proposed_end_time: proposedEndTime,
      });
      setRsvpEvent(null);
      await reloadEvents();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to RSVP.');
    }
  };

  const addColleague = async (userId: string) => {
    try {
      await webmailClient.addSubscription(userId);
      await loadSidebar();
      await reloadEvents();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to add calendar.');
    }
  };

  const removeColleague = async (targetUserId: string) => {
    try {
      await webmailClient.deleteSubscription(targetUserId);
      await loadSidebar();
      await reloadEvents();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to remove calendar.');
    }
  };

  const subscribedIds = new Set(subscriptions.map((s) => s.userId));
  const availableColleagues = directory.filter((d) => d.kind === 'user' && !subscribedIds.has(d.userId));

  const eventLabel = (evt: CalendarEvent) =>
    evt.isOwn === false && evt.visibility !== 'public' && !isOwnerOrAdmin ? 'Busy' : evt.title;

  const eventChip = (evt: CalendarEvent, style: React.CSSProperties = {}) => {
    const label = eventLabel(evt);
    const myAttendee = evt.attendees?.find(a => a.email.toLowerCase() === currentUserEmail.toLowerCase());
    const needsAction = myAttendee?.responseStatus === 'needs_action';

    return (
      <button
        type="button"
        data-calendar-event-id={evt.id}
        key={evt.id}
        className={`mb-0.5 min-h-6 cursor-pointer overflow-hidden rounded-sm border-l-[3px] px-1.5 py-1 text-left font-label text-label-sm leading-tight ${needsAction ? 'border-dashed border-2 border-light-secondary bg-light-secondary-container text-light-on-secondary-container dark:border-dark-secondary dark:bg-dark-secondary-container dark:text-dark-on-secondary-container' : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface'}`}
        onClick={(e) => {
          e.stopPropagation();
          setContextMenu(null);
          selectEvent(evt, e.currentTarget);
        }}
        onContextMenu={(e) => {
          // Right-click opens edit/resend/delete instead of the browser menu.
          e.preventDefault();
          e.stopPropagation();
          setTooltip(null);
          setContextMenu({ x: e.clientX, y: e.clientY, event: evt });
        }}
        onMouseEnter={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setTooltip({ x: rect.left, y: rect.bottom, event: evt });
        }}
        onMouseLeave={() => setTooltip((prev) => (prev?.event.id === evt.id ? null : prev))}
        style={{ pointerEvents: drag ? 'none' : undefined, ...style }}
      >
        {new Date(evt.startTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}  {label}
        {needsAction && <span className="ml-1 font-bold">!</span>}
      </button>
    );
  };

  // Hover card. Fixed-positioned so a chip clipped by its slot still gets a full
  // tooltip; it reports the same redaction the chip shows.
  const renderTooltip = () => {
    if (!tooltip || drag) return null;
    const { event } = tooltip;
    const visible = event.isOwn !== false || event.visibility === 'public' || isOwnerOrAdmin;
    return (
      <div
        role="tooltip"
        className="pointer-events-none fixed z-[1050] w-[260px] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-lowest p-gutter-sm text-body-sm text-light-on-surface shadow-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface"
        style={{
          position: 'fixed',
          top: Math.min(tooltip.y + 6, window.innerHeight - 96),
          left: Math.min(tooltip.x, window.innerWidth - 280),
        }}
      >
        <div className="mb-0.5 font-semibold">{eventLabel(event)}</div>
        <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {new Date(event.startTime).toLocaleString()} – {new Date(event.endTime).toLocaleTimeString()}
        </div>
        {visible && event.location && <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">{event.location}</div>}
      </div>
    );
  };

  const renderMonth = () => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<Date | null> = [
      ...Array.from({ length: firstDay }, () => null),
      ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
    ];
    return (
      <div className="overflow-hidden rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
        <div className="grid grid-cols-7 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low py-gutter-sm text-center font-label text-label-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant">
          {WEEKDAYS.map((d) => <div key={d}>{t(`calendar.weekday.${d}`)}</div>)}
        </div>
        <div className="grid grid-cols-7 auto-rows-[minmax(92px,1fr)] md:auto-rows-[minmax(112px,1fr)]">
          {cells.map((date, idx) => {
            if (!date) return <div key={`empty-${idx}`} className="border-b border-r border-light-outline-variant dark:border-dark-outline-variant" />;
            const isToday = sameDay(date, new Date());
            return (
              <div
                key={date.toISOString()}
                onClick={() => openDayCell(date)}
                className={`min-w-0 cursor-pointer overflow-hidden border-b border-r border-light-outline-variant dark:border-dark-outline-variant p-gutter-xs dark:border-dark-outline-variant md:p-gutter-sm ${isToday ? 'bg-light-secondary-container/30 dark:bg-dark-secondary-container/20' : 'hover:bg-light-surface-container dark:bg-dark-surface-container-low dark:hover:bg-dark-surface-container-low'}`}
              >
                <div className={`mb-1 font-mono text-mono-sm tabular-nums ${isToday ? 'font-bold text-light-secondary dark:text-dark-secondary' : 'text-light-on-surface dark:text-dark-on-surface'}`}>
                  {date.getDate()}
                </div>
                {eventsOn(date).slice(0, 3).map((event) => eventChip(event))}
                {eventsOn(date).length > 3 && <span className="font-label text-label-sm text-light-on-surface-variant">+{eventsOn(date).length - 3}</span>}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderTimeGrid = (days: Date[]) => (
    <div
      ref={gridRef}
      data-testid="calendar-time-grid"
      data-week-start-day={days[0]?.getDay()}
      className="max-h-[360px] select-none touch-none overflow-auto rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"
    >
      <div style={{ display: 'grid', gridTemplateColumns: `64px repeat(${days.length}, minmax(96px, 1fr))`, position: 'sticky', top: 0, background: 'var(--surface-container-low)', borderBottom: '1px solid var(--outline)', zIndex: 3 }}>
        <div />
        {days.map((d) => {
          const isToday = sameDay(d, new Date());
          const isWorkDay = workHours.workDays.includes(d.getDay());
          return (
            <div key={d.toISOString()} className={`border-l border-light-outline-variant dark:border-dark-outline-variant py-2 text-center font-label text-label-sm dark:border-dark-outline-variant ${isToday ? 'font-bold text-light-secondary dark:text-dark-secondary' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} ${isWorkDay ? '' : 'bg-light-surface-container dark:bg-dark-surface-container-low'}`}>
              {d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric' })}
            </div>
          );
        })}
      </div>
      <div className="sticky top-8 z-[2] grid border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:bg-dark-surface-container-low" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(96px, 1fr))` }}>
        <div className="flex items-center justify-center px-1 py-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{language === 'es' ? 'Todo el día' : 'All day'}</div>
        {days.map((day) => {
          const allDay = eventsOn(day).filter((event) => {
            const start = new Date(event.startTime);
            return start.getHours() === 0 && start.getMinutes() === 0 && new Date(event.endTime).getTime() - start.getTime() >= 20 * 60 * 60 * 1000;
          });
          return <div key={`all-day-${day.toISOString()}`} className={`min-h-10 border-l border-light-outline-variant dark:border-dark-outline-variant p-1 dark:border-dark-outline-variant ${sameDay(day, new Date()) ? 'bg-light-secondary-container/30 dark:bg-dark-secondary-container/20' : ''}`}>
            {allDay.map((event) => <button key={event.id} type="button" onClick={(e) => selectEvent(event, e.currentTarget)} className="block w-full truncate rounded border-l-2 border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high px-1.5 py-1 text-left font-label text-label-sm text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface">{eventLabel(event)}</button>)}
          </div>;
        })}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `64px repeat(${days.length}, 1fr)` }}>
        <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {HOURS.map((hour) => (
            <div key={hour} style={{ height: `${SLOT_HEIGHT * SLOTS_PER_HOUR}px` }} className="border-b border-light-outline-variant dark:border-dark-outline-variant px-1 py-0.5 text-right dark:border-dark-outline-variant">
              {String(hour).padStart(2, '0')}:00
            </div>
          ))}
        </div>
        {days.map((d) => {
          const selection = selectionBounds(d);
          const isWorkDay = workHours.workDays.includes(d.getDay());
          const isToday = sameDay(d, new Date());
          const currentMinutes = new Date().getHours() * 60 + new Date().getMinutes();
          return (
            <div key={d.toISOString()} style={{ position: 'relative' }} className={`border-l border-light-outline-variant dark:border-dark-outline-variant ${isToday ? 'bg-light-secondary-container/10 dark:bg-dark-secondary-container/10' : ''}`}>
              {HOURS.flatMap((hour) => HALVES.map((half) => {
                const slot = hour * SLOTS_PER_HOUR + half;
                const selected = !!selection && slot >= selection.from && slot <= selection.to;
                const withinWorkHours = isWorkDay && slot >= workHours.start && slot < workHours.end;
                return (
                  <div
                    key={slot}
                    onPointerDown={beginDrag(d, slot)}
                    onPointerEnter={extendDrag(d, slot)}
                    data-work-hours={withinWorkHours ? 'in' : 'out'}
                    style={{ height: `${SLOT_HEIGHT}px` }}
                    className={`cursor-pointer border-b ${half === 1 ? 'border-light-outline-variant dark:border-dark-outline-variant' : 'border-dashed border-light-outline-variant dark:border-dark-outline-variant/70 dark:border-dark-outline-variant/70'} ${selected ? 'bg-light-secondary-container/50 dark:bg-dark-secondary-container/40' : withinWorkHours ? '' : 'bg-light-surface-container dark:bg-dark-surface-container-low/70 dark:bg-dark-surface-container-low/70'}`}
                  />
                );
              }))}
              {isToday && <div aria-label={language === 'es' ? 'Hora actual' : 'Current time'} className="pointer-events-none absolute left-0 right-0 z-[4] flex items-center" style={{ top: `${(currentMinutes / SLOT_MINUTES) * SLOT_HEIGHT}px` }}><span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-light-error dark:bg-dark-error" /><span className="h-px flex-1 bg-light-error dark:bg-dark-error" /></div>}
              {eventLayoutsForDay(d).map(({ event, startMinutes, endMinutes, lane, laneCount }) => {
                const eventStart = new Date(event.startTime);
                if (eventStart.getHours() === 0 && eventStart.getMinutes() === 0 && new Date(event.endTime).getTime() - eventStart.getTime() >= 20 * 60 * 60 * 1000) return null;
                const top = (startMinutes / SLOT_MINUTES) * SLOT_HEIGHT;
                const height = Math.max(SLOT_HEIGHT, ((endMinutes - startMinutes) / SLOT_MINUTES) * SLOT_HEIGHT - 2);
                const width = `${100 / laneCount}%`;
                const left = `${(lane * 100) / laneCount}%`;
                return eventChip(event, {
                  position: 'absolute',
                  top: `${top}px`,
                  left,
                  width: `calc(${width} - 4px)`,
                  height: `${height}px`,
                  marginBottom: 0,
                  whiteSpace: 'normal',
                  zIndex: 2,
                });
              })}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderWeek = () => {
    const s = startOfWeek(anchorDate);
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(s);
      d.setDate(s.getDate() + i);
      return d;
    });
    return <>
      <div className="mb-gutter-sm grid grid-cols-7 gap-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm pt-gutter-md text-center dark:border-dark-outline-variant lg:hidden">{week.map((day) => <button key={day.toISOString()} type="button" aria-pressed={sameDay(day, anchorDate)} onClick={() => setAnchorDate(day)} className={`flex flex-col items-center rounded py-1 font-mono text-mono-sm tabular-nums ${sameDay(day, anchorDate) ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary' : 'text-light-on-surface dark:text-dark-on-surface'}`}><span className="font-label text-label-sm">{new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(day)}</span><span>{day.getDate()}</span></button>)}</div>
      <div className="lg:hidden">{renderMobileDayAgenda(anchorDate)}</div>
      <div className="hidden lg:block">{renderTimeGrid(week.slice(0, 5))}</div>
    </>;
  };

  const renderMobileDayAgenda = (day: Date) => {
    const items = eventsOn(day);
    return <div className="flex flex-col gap-gutter-md">{items.length === 0 ? <p className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">{t('calendar.empty')}</p> : items.map((event) => {
      const pending = event.attendees?.some((attendee) => attendee.email.toLowerCase() === currentUserEmail.toLowerCase() && attendee.responseStatus === 'needs_action');
      const organizerName = directory.find((person) => person.email.toLowerCase() === event.organizer?.toLowerCase())?.displayName ?? event.organizer?.split('@')[0].replace('.', ' ');
      const startsAtMidnight = new Date(event.startTime).getHours() === 0 && new Date(event.startTime).getMinutes() === 0;
      const allDay = startsAtMidnight && new Date(event.endTime).getTime() - new Date(event.startTime).getTime() >= 20 * 60 * 60 * 1000;
      return <article key={event.id} className={`${allDay ? 'rounded-lg bg-light-flag-blue-container px-gutter-md py-gutter-md dark:bg-dark-flag-blue-container' : `rounded-lg border bg-light-surface-container dark:bg-dark-surface-container-lowest ${pending ? 'p-gutter-md' : 'p-gutter-lg'} dark:bg-dark-surface-container-lowest ${pending ? 'border-dashed border-2 border-light-secondary dark:border-dark-secondary' : 'border-light-outline-variant dark:border-dark-outline-variant'}`}`}>
        <button type="button" onClick={(e) => selectEvent(event, e.currentTarget)} className="flex w-full gap-3 text-left">
          {!allDay && <span className="w-1 shrink-0 rounded bg-light-secondary" />}
          <span className="min-w-0 flex-1">
            <span className={`block font-mono text-mono-sm ${allDay ? 'text-light-on-flag-blue-container dark:text-dark-on-flag-blue-container' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>{allDay ? (language === 'es' ? 'Todo el día · 14–15 dic' : 'All day · Dec 14–15') : `${new Date(event.startTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}–${new Date(event.endTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}${pending ? ` · ${t('calendar.invitationPending')}` : ''}`}</span>
            <span className={`block break-words font-label text-label-md ${allDay ? 'text-light-on-flag-blue-container dark:text-dark-on-flag-blue-container' : 'text-light-on-surface dark:text-dark-on-surface'}`}>{eventLabel(event)}</span>
            {pending && organizerName && <span className="block font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{language === 'es' ? 'Organizador' : 'Organizer'}: {organizerName} · {event.location}</span>}
            {!pending && !allDay && event.location && <span className="block font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{organizerName ? `${organizerName} · ` : ''}{event.location}</span>}
          </span>
          {pending && <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-light-secondary text-label-sm text-light-on-secondary">!</span>}
        </button>
        {pending && <div className="mt-3 flex gap-gutter-xs pl-4"><button type="button" className="h-8 flex-1 rounded bg-light-secondary px-gutter-sm font-label text-label-sm text-light-on-secondary" onClick={() => setRsvpEvent(event)}>{language === 'es' ? 'Aceptar' : 'Accept'}</button><button type="button" className="h-8 flex-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low px-gutter-sm font-label text-label-sm" onClick={() => setRsvpEvent(event)}>{language === 'es' ? 'Tentativo' : 'Maybe'}</button><button type="button" className="h-8 flex-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low px-gutter-sm font-label text-label-sm" onClick={() => setRsvpEvent(event)}>{t('calendar.otherTimeShort')}</button></div>}
      </article>;
    })}</div>;
  };

  const renderAgenda = () => {
    const start = startOfWeek(anchorDate);
    const days = Array.from({ length: 7 }, (_, index) => { const day = new Date(start); day.setDate(start.getDate() + index); return day; });
    const items = days.flatMap((day) => eventsOn(day).map((event) => ({ day, event })));
    return <div className="flex flex-col gap-gutter-md">{items.length === 0 ? <div className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-lowest p-gutter-xl text-center text-body-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface-variant">{t('calendar.empty')}</div> : items.map(({ day, event }) => {
      const attendee = event.attendees?.find((item) => item.email.toLowerCase() === currentUserEmail.toLowerCase());
      const pending = attendee?.responseStatus === 'needs_action';
      return <article key={event.id} className={`rounded-md border bg-light-surface-container dark:bg-dark-surface-container-lowest p-gutter-md dark:bg-dark-surface-container-lowest ${pending ? 'border-dashed border-2 border-light-secondary dark:border-dark-secondary' : 'border-light-outline-variant dark:border-dark-outline-variant'}`}><button type="button" className="w-full text-left" onClick={(e) => selectEvent(event, e.currentTarget)}><span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{day.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })} · {new Date(event.startTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}–{new Date(event.endTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}{pending ? ` · ${t('calendar.invitationPending')}` : ''}</span><h2 className="mt-1 font-body !text-title-sm text-light-on-surface dark:text-dark-on-surface">{eventLabel(event)}</h2>{event.location && <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{event.location}</span>}</button>{pending && <div className="mt-3 flex gap-gutter-xs"><button type="button" aria-label={t('calendar.respond')} className="flex-1 rounded bg-light-secondary px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" onClick={() => { setSelectedEvent(null); setSelectedEventRect(null); setRsvpEvent(event); }}>{language === 'es' ? 'Aceptar' : 'Accept'}</button><button type="button" className="flex-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-low" onClick={() => { setSelectedEvent(null); setSelectedEventRect(null); setRsvpEvent(event); }}>{language === 'es' ? 'Tentativo' : 'Maybe'}</button><button type="button" className="flex-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-low" onClick={() => { setSelectedEvent(null); setSelectedEventRect(null); setRsvpEvent(event); }}>{t('calendar.otherTimeShort')}</button></div>}</article>;
    })}</div>;
  };

  const canEditSelected = selectedEvent?.canEdit;
  const detailsVisible = selectedEvent && (selectedEvent.isOwn !== false || selectedEvent.visibility === 'public' || isOwnerOrAdmin);
  const newEvent = () => {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    const end = new Date(start);
    end.setHours(start.getHours() + 1);
    openDialog(start, end);
  };
  const toggleCalendar = (email: string) => setHiddenCalendars((previous) => {
    const next = new Set(previous);
    if (next.has(email)) next.delete(email); else next.add(email);
    return next;
  });

  return (
    <section className="flex min-h-full flex-col bg-light-surface dark:bg-dark-surface">
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="hidden flex-col gap-gutter-lg border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low lg:flex">
          <button type="button" onClick={newEvent} className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-secondary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-secondary hover:brightness-95 dark:bg-dark-secondary dark:text-dark-on-secondary"><Plus size={18} />{t('calendar.newEvent')}</button>
          {renderMiniMonth()}
          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-label !text-label-md text-light-on-surface dark:text-dark-on-surface">{t('calendar.myCalendar')}</h2>
            <label className="flex items-center justify-between gap-gutter-sm rounded px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"><span className="flex min-w-0 items-center gap-gutter-sm truncate"><Checkbox checked disabled readOnly />{currentUserEmail || t('calendar.myCalendar')}</span><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-light-secondary dark:bg-dark-secondary" /></label>
          </section>
          {isOwnerOrAdmin ? <section className="flex flex-col gap-gutter-sm"><h2 className="font-label !text-label-md text-light-on-surface dark:text-dark-on-surface">{t('calendar.tenantCalendars')}</h2>{directory.filter((d) => d.kind === 'user' && d.email !== currentUserEmail && !d.email.toLowerCase().includes('service') && !d.displayName.toLowerCase().includes('service')).map((person) => <label key={person.email} className="flex items-center justify-between gap-gutter-sm font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"><span className="flex min-w-0 items-center gap-gutter-sm truncate"><Checkbox checked={!hiddenCalendars.has(person.email)} onChange={() => toggleCalendar(person.email)} />{person.displayName}</span><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${'bg-light-outline-variant dark:bg-dark-outline-variant'}`} /></label>)}</section> : <section className="flex flex-col gap-gutter-sm"><h2 className="font-label !text-label-md text-light-on-surface dark:text-dark-on-surface">{t('calendar.colleagueCalendars')}</h2>{subscriptions.length === 0 && <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.noSubscriptions')}</p>}{subscriptions.map((sub) => <div key={sub.userId} className="flex items-center justify-between gap-gutter-sm"><label className="flex min-w-0 flex-1 items-center justify-between gap-gutter-sm truncate rounded px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"><span className="flex min-w-0 items-center gap-gutter-sm truncate"><Checkbox checked={!hiddenCalendars.has(sub.email)} onChange={() => toggleCalendar(sub.email)} />{sub.displayName}</span><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${'bg-light-outline-variant dark:bg-dark-outline-variant'}`} /></label><button type="button" className="font-label text-label-sm text-light-on-surface-variant hover:text-light-error dark:text-dark-on-surface-variant dark:hover:text-dark-error" title={t('calendar.removeSubscription')} onClick={() => void removeColleague(sub.userId)}>×</button></div>)}{availableColleagues.length > 0 && <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.addSubscription')}<Select className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" value="" onChange={(event) => { if (event.target.value) void addColleague(event.target.value); }}><option value="">{t('calendar.chooseColleague')}</option>{availableColleagues.map((person) => <option key={person.userId} value={person.userId}>{person.displayName}</option>)}</Select></label>}</section>}
          {mailboxAccounts.some((account) => account.kind === 'shared') && <p className="mt-auto border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:text-dark-on-surface-variant">{t('calendar.sharedMailboxNote')}</p>}
        </aside>

        <main className="min-w-0 bg-light-surface-container dark:bg-dark-surface-container-lowest px-page-margin pb-gutter-md pt-0 dark:bg-dark-surface-container-lowest md:pb-gutter-lg lg:p-0">
          <header className="mb-0 flex min-h-14 flex-wrap items-center justify-between gap-gutter-md border-b border-transparent py-2 dark:border-transparent lg:px-gutter-xl lg:py-gutter-md lg:border-light-outline-variant dark:border-dark-outline-variant dark:lg:border-dark-outline-variant">
            <div className="flex items-center gap-gutter-md"><CalendarDays className="hidden text-light-secondary dark:text-dark-secondary lg:block" size={23} /><h1 className="font-headline !text-title-md md:!text-headline-md text-light-primary dark:text-dark-primary"><span className="lg:hidden">{anchorDate.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</span><span className="hidden lg:inline">{headerLabel}</span></h1><span className="flex items-center gap-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs"><span aria-hidden="true">🌐</span><span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">{Intl.DateTimeFormat(locale, { timeZoneName: 'short' }).formatToParts(new Date()).find((part) => part.type === 'timeZoneName')?.value ?? Intl.DateTimeFormat().resolvedOptions().timeZone}</span></span></div>
            <div className="flex flex-wrap items-center gap-gutter-xs"><button type="button" className="rounded border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface dark:border-dark-outline-variant dark:text-dark-on-surface" onClick={() => setAnchorDate(new Date())}>{t('calendar.today')}</button><button type="button" aria-label={t('calendar.previous')} className="hidden rounded p-gutter-xs text-light-on-surface-variant hover:bg-light-surface-container dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-low lg:inline-flex" onClick={() => shift(-1)}><ChevronLeft size={18} /></button><button type="button" aria-label={t('calendar.next')} className="hidden rounded p-gutter-xs text-light-on-surface-variant hover:bg-light-surface-container dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-low lg:inline-flex" onClick={() => shift(1)}><ChevronRight size={18} /></button><button type="button" aria-label={language === 'es' ? 'Vista agenda o semana' : 'Agenda or week view'} className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container dark:bg-dark-surface-container-low lg:hidden" onClick={() => setViewMode(viewMode === 'agenda' ? 'week' : 'agenda')}><CalendarDays size={20} /></button><div role="tablist" aria-label={t('calendar.views')} className="hidden rounded border border-light-outline-variant dark:border-dark-outline-variant p-0.5 dark:border-dark-outline-variant lg:flex">{(['month', 'week', 'day', 'agenda'] as const).map((mode) => <button key={mode} type="button" role="tab" aria-selected={viewMode === mode} className={`rounded px-gutter-sm py-gutter-xs font-label text-label-sm ${viewMode === mode ? 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`} onClick={() => setViewMode(mode)}>{mode === 'day' ? (language === 'es' ? 'Día' : 'Day') : t(`calendar.view.${mode}`)}</button>)}</div><button type="button" onClick={newEvent} className="hidden items-center gap-gutter-xs rounded bg-light-secondary px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary lg:inline-flex"><Plus size={16} /><span>{t('calendar.newEvent')}</span></button></div>
          </header>
          {viewMode === 'agenda' && renderWeekStrip()}
          {error && <div role="alert" className="mb-gutter-md rounded border border-light-error-container bg-light-error-container px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-error-container dark:border-dark-error-container dark:bg-dark-error-container dark:text-dark-on-error-container">{error}</div>}
          {viewMode === 'month' ? renderMonth() : viewMode === 'week' ? renderWeek() : viewMode === 'day' ? <>{renderWeekStrip()}{renderTimeGrid([anchorDate])}</> : renderAgenda()}
        </main>
      </div>

      {renderTooltip()}

      {selectedEvent && (
        <CalendarEventDialog
          event={selectedEvent}
          canEdit={!!canEditSelected}
          detailsVisible={!!detailsVisible}
          currentUserEmail={currentUserEmail}
          anchorRect={selectedEventRect}
          onClose={() => { setSelectedEvent(null); setSelectedEventRect(null); }}
          onEdit={openEditDialog}
          onDelete={(evt) => {
            setSelectedEvent(null);
            setSelectedEventRect(null);
            void handleDelete(evt);
          }}
          onResend={(evt) => void handleResendInvitations(evt)}
          onAcceptProposal={(evt, attendeeId) => void handleAcceptProposal(evt, attendeeId)}
          onDeclineProposal={(evt, attendeeId) => void handleDeclineProposal(evt, attendeeId)}
          onOpenRsvp={(evt) => {
            setSelectedEvent(null);
            setSelectedEventRect(null);
            setRsvpEvent(evt);
          }}
        />
      )}

      {rsvpEvent && (
        <CalendarRsvpDialog
          event={rsvpEvent}
          onRsvp={handleRsvp}
          onClose={() => setRsvpEvent(null)}
        />
      )}

      {contextMenu && (
        <CalendarEventContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          event={contextMenu.event}
          canEdit={!!contextMenu.event.canEdit}
          isOrganizer={contextMenu.event.isOwn !== false}
          onOpen={(evt) => {
            setContextMenu(null);
            selectEvent(evt);
          }}
          onEdit={openEditDialog}
          onResend={(evt) => void handleResendInvitations(evt)}
          onDelete={(evt) => void handleDelete(evt)}
          onClose={() => setContextMenu(null)}
        />
      )}

      {dialogOpen && (
        <SchedulingActivitiesDialog
          currentUserEmail={currentUserEmail}
          currentUserId={currentUserId}
          event={editingEvent ?? undefined}
          initialStartTime={dialogStart}
          initialEndTime={dialogEnd}
          contacts={contacts}
          onClose={() => {
            setDialogOpen(false);
            setEditingEvent(null);
          }}
          onSaved={reloadEvents}
        />
      )}
      <button type="button" onClick={newEvent} aria-label={t('calendar.newEvent')} className="fixed bottom-20 right-gutter-lg z-20 inline-flex h-11 items-center justify-center gap-gutter-xs rounded-lg bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary shadow-lg dark:bg-dark-secondary dark:text-dark-on-secondary lg:hidden"><Plus size={18} /><span>{t('calendar.newEventShort')}</span></button>
    </section>
  );
};

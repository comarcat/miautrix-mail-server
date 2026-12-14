import React from 'react';
import { CalendarDays, Clock3, MapPin, Pencil, Send, Trash2, Users } from 'lucide-react';
import type { CalendarEvent } from '../types';
import { Button, Dialog } from './ui';
import { useI18n } from '../i18n';

interface CalendarEventDialogProps {
  event: CalendarEvent;
  canEdit: boolean;
  detailsVisible: boolean;
  currentUserEmail: string;
  onClose: () => void;
  onEdit: (event: CalendarEvent) => void;
  onDelete: (event: CalendarEvent) => void;
  onResend: (event: CalendarEvent) => void;
  onAcceptProposal: (event: CalendarEvent, attendeeId: string) => void;
  onDeclineProposal: (event: CalendarEvent, attendeeId: string) => void;
  onOpenRsvp: (event: CalendarEvent) => void;
}

export const CalendarEventDialog: React.FC<CalendarEventDialogProps> = ({
  event, canEdit, detailsVisible, currentUserEmail, onClose, onEdit, onDelete,
  onResend, onAcceptProposal, onDeclineProposal, onOpenRsvp,
}) => {
  const { t, language } = useI18n();
  const locale = language === 'es' ? 'es-ES' : 'en-US';
  const organizer = event.isOwn !== false;
  const myAttendee = event.attendees?.find((attendee) => attendee.email.toLowerCase() === currentUserEmail.toLowerCase());
  const pending = myAttendee?.responseStatus === 'needs_action';
  const date = new Date(event.startTime);
  const responseText = (status: string) => {
    if (status === 'accepted') return t('calendar.response.accepted');
    if (status === 'tentative') return t('calendar.response.tentative');
    if (status === 'declined') return t('calendar.response.declined');
    if (status === 'reschedule_proposed') return t('calendar.response.rescheduleProposed');
    return t('calendar.response.needsAction');
  };

  return <Dialog open title={detailsVisible ? event.title : t('calendar.busy')} onClose={onClose} className="w-full max-w-3xl" testId="calendar-event-detail">
    <div className="grid gap-gutter-lg p-gutter-lg md:grid-cols-[minmax(0,1fr)_260px]">
      <div className="flex flex-col gap-gutter-md">
        {event.externallyEdited && <p role="status" className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant">{t('calendar.externallyEdited')}</p>}
        <div className="flex items-center gap-gutter-sm font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><Clock3 size={16} /><span>{date.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · {date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}–{new Date(event.endTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</span></div>
        {detailsVisible ? <>
          <div className="flex items-start gap-gutter-sm"><CalendarDays className="mt-0.5 text-light-secondary dark:text-dark-secondary" size={18} /><div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.organizer')}</span><span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{event.organizer || '—'}</span></div></div>
          {event.location && <div className="flex items-start gap-gutter-sm"><MapPin className="mt-0.5 text-light-secondary dark:text-dark-secondary" size={18} /><div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.location')}</span><span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{event.location}</span></div></div>}
          {event.description && <div className="rounded-md bg-light-surface-container-low p-gutter-md font-body text-body-md text-light-on-surface dark:bg-dark-surface-container-low dark:text-dark-on-surface"><span className="mb-1 block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.agenda')}</span>{event.description}</div>}
          {event.attendees?.length ? <section className="border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant"><h3 className="mb-gutter-sm flex items-center gap-gutter-sm font-headline !text-title-sm text-light-primary dark:text-dark-primary"><Users size={17} />{t('calendar.attendees')}</h3><ul className="flex flex-col gap-gutter-sm">{event.attendees.map((attendee) => <li key={attendee.id} className="flex flex-wrap items-center justify-between gap-gutter-sm rounded bg-light-surface-container-low px-gutter-md py-gutter-sm dark:bg-dark-surface-container-low"><span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{attendee.displayName || attendee.email}<span className="ml-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{responseText(attendee.responseStatus)}</span>{attendee.responseStatus === 'reschedule_proposed' && attendee.proposedStartTime && <span className="block text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.proposedTime')}: {new Date(attendee.proposedStartTime).toLocaleString()}{attendee.proposalNote && ` · ${attendee.proposalNote}`}</span>}</span>{canEdit && attendee.responseStatus === 'reschedule_proposed' && <span className="flex gap-gutter-xs"><Button type="button" onClick={() => onAcceptProposal(event, attendee.id)}>{t('calendar.acceptProposal')}</Button><Button type="button" variant="secondary" onClick={() => onDeclineProposal(event, attendee.id)}>{t('calendar.declineProposal')}</Button></span>}</li>)}</ul></section> : null}
          {pending && !organizer && <div className="border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant"><Button type="button" onClick={() => onOpenRsvp(event)}>{t('calendar.respondInvitation')}</Button></div>}
        </> : <p className="rounded-md bg-light-surface-container-low p-gutter-md font-body text-body-sm text-light-on-surface-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant">{t('calendar.privateDetails')}</p>}
      </div>
      <aside className="flex flex-col gap-gutter-sm border-t border-light-outline-variant pt-gutter-md md:border-l md:border-t-0 md:pl-gutter-lg md:pt-0 dark:border-dark-outline-variant">
        {canEdit && organizer && !event.externallyEdited && <>
          <Button type="button" variant="secondary" className="justify-center" onClick={() => onEdit(event)}><Pencil size={16} />{t('calendar.editEvent')}</Button>
          <Button type="button" variant="secondary" className="justify-center" onClick={() => onResend(event)}><Send size={16} />{t('calendar.resendInvitations')}</Button>
          <Button type="button" variant="destructive" className="justify-center" onClick={() => onDelete(event)}><Trash2 size={16} />{t('calendar.deleteEvent')}</Button>
        </>}
        {myAttendee && !pending && <span className="rounded-full bg-light-surface-container-high px-gutter-md py-gutter-xs text-center font-label text-label-sm text-light-on-surface dark:bg-dark-surface-container-high dark:text-dark-on-surface">{responseText(myAttendee.responseStatus)}</span>}
      </aside>
    </div>
  </Dialog>;
};

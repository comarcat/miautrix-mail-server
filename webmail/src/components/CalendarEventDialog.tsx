import React from 'react';
import { CalendarDays, CheckCircle2, Clock3, HelpCircle, MapPin, Pencil, Send, Trash2, Users, XCircle } from 'lucide-react';
import type { CalendarEvent } from '../types';
import { Button, Dialog } from './ui';
import { useI18n } from '../i18n';
import { useCompactLayout } from '../app/useCompactLayout';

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
  anchorRect?: DOMRect | null;
}

export const CalendarEventDialog: React.FC<CalendarEventDialogProps> = ({
  event, canEdit, detailsVisible, currentUserEmail, onClose, onEdit, onDelete,
  onResend, onAcceptProposal, onDeclineProposal, onOpenRsvp, anchorRect,
}) => {
  const { t, language } = useI18n();
  const isCompact = useCompactLayout();
  const locale = language === 'es' ? 'es-ES' : 'en-US';
  const organizer = event.isOwn !== false;
  const myAttendee = event.attendees?.find((attendee) => attendee.email.toLowerCase() === currentUserEmail.toLowerCase());
  const date = new Date(event.startTime);
  const popover = anchorRect && !isCompact;
  const popoverPosition: React.CSSProperties | undefined = popover ? {
    position: 'fixed',
    top: Math.max(8, Math.min(anchorRect.bottom + 33, window.innerHeight - 488)),
    left: Math.max(8, Math.min(anchorRect.left - 384, window.innerWidth - 523)),
    width: 'min(515px, calc(100vw - 16px))',
    maxWidth: 'none',
    maxHeight: 'calc(100dvh - 16px)',
    margin: 0,
  } : undefined;
  const responseText = (status: string) => {
    if (status === 'accepted') return t('calendar.response.accepted');
    if (status === 'tentative') return t('calendar.response.tentative');
    if (status === 'declined') return t('calendar.response.declined');
    if (status === 'reschedule_proposed') return t('calendar.response.rescheduleProposed');
    return t('calendar.response.needsAction');
  };

  return <Dialog open title={detailsVisible ? event.title : t('calendar.busy')} onClose={onClose} className={popover ? '!rounded-lg !p-0 [&_.ui-dialog-header]:px-gutter-lg [&_.ui-dialog-header]:pt-gutter-lg [&_.ui-dialog-header]:pb-gutter-xs [&_.ui-dialog-header_h2]:!text-title-md' : 'w-full max-w-xl'} backdropClassName={popover ? '!grid !place-items-start !p-0 !bg-black/10' : ''} style={popoverPosition} testId="calendar-event-detail">
    <div className={`flex flex-col ${popover ? 'gap-gutter-sm p-gutter-md' : 'gap-gutter-lg p-gutter-lg'}`}>
      <div className="flex flex-col gap-gutter-md">
          {event.externallyEdited && <p role="status" className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant">{t('calendar.externallyEdited')}</p>}
        <div className="flex items-center gap-gutter-sm font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><Clock3 size={16} /><span>{date.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · {date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}–{new Date(event.endTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</span></div>
        {detailsVisible ? <>
          {event.recurrenceFrequency && event.recurrenceFrequency !== 'none' && <div className="flex items-center gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><span aria-hidden="true">↻</span><span className="font-body text-body-sm">{language === 'es' ? 'Se repite cada mes' : 'Repeats monthly'}</span></div>}
          {event.location && <div className="flex items-center gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><MapPin size={16} /><span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{event.location}</span></div>}
          <div className="flex items-center gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><CalendarDays size={16} /><span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{t('calendar.organizer')}: {(event.attendees?.find((attendee) => attendee.email === event.organizer)?.displayName || event.organizer || '—').replace(' (Organizador)', '')}</span></div>
          {event.description && <p className="border-t border-light-outline-variant pt-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:text-dark-on-surface-variant">{event.description}</p>}
          {event.attendees?.length ? <section className="border-t border-light-outline-variant pt-gutter-sm dark:border-dark-outline-variant"><h3 className="mb-gutter-xs flex items-center gap-gutter-sm font-label !text-label-md text-light-primary dark:text-dark-primary"><Users size={16} />{event.attendees.length} {language === 'es' ? 'invitados' : 'guests'} · {event.attendees.filter((attendee) => attendee.responseStatus === 'accepted').length} {language === 'es' ? 'aceptaron' : 'accepted'}</h3><ul className="flex flex-col">{event.attendees.map((attendee) => { const statusIcon = attendee.responseStatus === 'accepted' ? <CheckCircle2 size={15} className="text-light-secondary dark:text-dark-secondary" /> : attendee.responseStatus === 'declined' ? <XCircle size={15} className="text-light-error dark:text-dark-error" /> : <HelpCircle size={15} className="text-light-flag-amber dark:text-dark-flag-amber" />; return <li key={attendee.id} className="flex flex-wrap items-center justify-between gap-gutter-sm py-1"><span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{attendee.displayName || attendee.email}{attendee.responseStatus === 'reschedule_proposed' && attendee.proposedStartTime && <span className="block text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.proposedTime')}: {new Date(attendee.proposedStartTime).toLocaleString()}{attendee.proposalNote && ` · ${attendee.proposalNote}`}</span>}</span><span className="ml-auto flex items-center" aria-label={responseText(attendee.responseStatus)}>{statusIcon}</span>{canEdit && attendee.responseStatus === 'reschedule_proposed' && <span className="flex gap-gutter-xs"><Button type="button" onClick={() => onAcceptProposal(event, attendee.id)}>{t('calendar.acceptProposal')}</Button><Button type="button" variant="secondary" onClick={() => onDeclineProposal(event, attendee.id)}>{t('calendar.declineProposal')}</Button></span>}</li>; })}</ul></section> : null}
        </> : <p className="rounded-md bg-light-surface-container-low p-gutter-md font-body text-body-sm text-light-on-surface-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant">{t('calendar.privateDetails')}</p>}
      </div>
      <aside className="flex flex-col gap-gutter-sm border-t border-light-outline-variant pt-gutter-sm dark:border-dark-outline-variant">
        {canEdit && organizer && !event.externallyEdited && <>
          <Button type="button" variant="secondary" className="justify-center" onClick={() => onEdit(event)}><Pencil size={16} />{t('calendar.editEvent')}</Button>
          <Button type="button" variant="secondary" className="justify-center" onClick={() => onResend(event)}><Send size={16} />{t('calendar.resendInvitations')}</Button>
          <Button type="button" variant="destructive" className="justify-center" onClick={() => onDelete(event)}><Trash2 size={16} />{t('calendar.deleteEvent')}</Button>
        </>}
        {myAttendee && !organizer && detailsVisible && <div className="border-t border-light-outline-variant pt-gutter-sm dark:border-dark-outline-variant"><div className="grid grid-cols-3 gap-gutter-xs">{(['accepted', 'tentative', 'declined'] as const).map((response) => <Button key={response} type="button" variant={myAttendee.responseStatus === response ? 'primary' : 'secondary'} className="justify-center px-2 text-center" onClick={() => onOpenRsvp(event)}>{t(`calendar.response.${response}`)}</Button>)}</div></div>}
      </aside>
    </div>
  </Dialog>;
};

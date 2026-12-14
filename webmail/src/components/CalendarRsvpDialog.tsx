import React, { useState } from 'react';
import { Check, Clock3, HelpCircle, X } from 'lucide-react';
import type { CalendarEvent } from '../types';
import { Button, Dialog } from './ui';
import { useI18n } from '../i18n';

interface CalendarRsvpDialogProps {
  event: CalendarEvent;
  onRsvp: (event: CalendarEvent, response: string, note?: string, proposedStartTime?: string, proposedEndTime?: string) => void;
  onClose: () => void;
}

export const CalendarRsvpDialog: React.FC<CalendarRsvpDialogProps> = ({ event, onRsvp, onClose }) => {
  const { t } = useI18n();
  const [note, setNote] = useState('');
  const [proposedStartTime, setProposedStartTime] = useState(event.startTime.slice(0, 16));
  const [proposedEndTime, setProposedEndTime] = useState(event.endTime.slice(0, 16));

  return <Dialog open title={t('calendar.respondInvitation')} onClose={onClose} className="w-full max-w-xl" testId="calendar-rsvp-dialog">
    <div className="flex flex-col gap-gutter-md p-gutter-lg">
      <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{t('calendar.respondFor')} <strong>{event.title}</strong></p>
      <div className="grid grid-cols-1 gap-gutter-sm sm:grid-cols-2">
        <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.proposedStart')}<input className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" type="datetime-local" value={proposedStartTime} onChange={(eventChange) => setProposedStartTime(eventChange.target.value)} /></label>
        <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.proposedEnd')}<input className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" type="datetime-local" value={proposedEndTime} onChange={(eventChange) => setProposedEndTime(eventChange.target.value)} /></label>
      </div>
      <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('calendar.optionalNote')}<textarea className="min-h-20 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" placeholder={t('calendar.optionalNote')} value={note} onChange={(eventChange) => setNote(eventChange.target.value)} /></label>
      <div className="flex flex-wrap justify-end gap-gutter-xs border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant">
        <Button type="button" onClick={() => { onRsvp(event, 'accepted', note); onClose(); }}><Check size={16} />{t('calendar.attend')}</Button>
        <Button type="button" variant="secondary" onClick={() => { onRsvp(event, 'tentative', note); onClose(); }}><HelpCircle size={16} />{t('calendar.maybe')}</Button>
        <Button type="button" variant="secondary" onClick={() => { onRsvp(event, 'declined', note); onClose(); }}><X size={16} />{t('calendar.decline')}</Button>
        <Button type="button" variant="secondary" onClick={() => { onRsvp(event, 'reschedule', note, new Date(proposedStartTime).toISOString(), new Date(proposedEndTime).toISOString()); onClose(); }}><Clock3 size={16} />{t('calendar.proposeNewTime')}</Button>
      </div>
    </div>
  </Dialog>;
};

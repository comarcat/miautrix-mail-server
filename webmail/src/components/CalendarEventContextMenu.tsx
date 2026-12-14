import React, { useEffect, useRef } from 'react';
import type { CalendarEvent } from '../types';
import { useI18n } from '../i18n';

interface CalendarEventContextMenuProps {
  x: number;
  y: number;
  event: CalendarEvent;
  canEdit: boolean;
  isOrganizer: boolean;
  onOpen: (event: CalendarEvent) => void;
  onEdit: (event: CalendarEvent) => void;
  onResend: (event: CalendarEvent) => void;
  onDelete: (event: CalendarEvent) => void;
  onClose: () => void;
}

const MENU_WIDTH = 220;
const MENU_HEIGHT = 150;

// Position a right-click menu so it never opens off-screen.
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export const CalendarEventContextMenu: React.FC<CalendarEventContextMenuProps> = ({
  x,
  y,
  event,
  canEdit,
  isOrganizer,
  onOpen,
  onEdit,
  onResend,
  onDelete,
  onClose,
}) => {
  const { t } = useI18n();
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Dismiss on Escape, any outside click, another right-click, scroll, or resize —
  // the same contract the inbox menu honours.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onScroll = (e: Event) => {
      const el = menuRef.current;
      const target = e.target;
      if (el && target instanceof Node && el.contains(target)) return;
      onClose();
    };

    document.addEventListener('click', onClose);
    document.addEventListener('contextmenu', onClose);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onClose);

    return () => {
      document.removeEventListener('click', onClose);
      document.removeEventListener('contextmenu', onClose);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  const style: React.CSSProperties = { top: clamp(y, 8, Math.max(8, window.innerHeight - MENU_HEIGHT - 8)), left: clamp(x, 8, Math.max(8, window.innerWidth - MENU_WIDTH - 8)) };

  return (
    <div className="fixed z-[110] min-w-[220px] rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-1 shadow-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" ref={menuRef} role="menu" style={style}>
      <button type="button" className="block w-full rounded px-gutter-md py-gutter-sm text-left font-body text-body-sm text-light-on-surface hover:bg-light-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container-low" role="menuitem" onClick={() => onOpen(event)}>{t('calendar.openEvent')}</button>
      {canEdit && isOrganizer && <>
        <button type="button" className="block w-full rounded px-gutter-md py-gutter-sm text-left font-body text-body-sm text-light-on-surface hover:bg-light-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container-low" role="menuitem" onClick={() => onEdit(event)}>{t('calendar.editAndUpdate')}</button>
        <button type="button" className="block w-full rounded px-gutter-md py-gutter-sm text-left font-body text-body-sm text-light-on-surface hover:bg-light-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container-low" role="menuitem" onClick={() => onResend(event)}>{t('calendar.resendInvitations')}</button>
        <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />
        <button type="button" className="block w-full rounded px-gutter-md py-gutter-sm text-left font-body text-body-sm text-light-error hover:bg-light-error-container dark:text-dark-error dark:hover:bg-dark-error-container" role="menuitem" onClick={() => onDelete(event)}>{t('calendar.deleteEvent')}</button>
      </>}
    </div>
  );
};

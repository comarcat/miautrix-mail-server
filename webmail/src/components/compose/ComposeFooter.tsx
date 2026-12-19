import { ArrowLeft, Paperclip, Save, Send, Trash2, X } from 'lucide-react';
import { Button } from '../ui';

interface Props {
  sendLabel: string; discardLabel: string; saveLabel: string; closeLabel: string; attachLabel: string; title: string;
  onSend: () => void; onDiscard: () => void; onSave: () => void; onClose: () => void; onAttach: () => void;
  saving: boolean;
}

export function ComposeFooter({ sendLabel, discardLabel, saveLabel, closeLabel, attachLabel, title, onSend, onDiscard, onSave, onClose, onAttach, saving }: Props) {
  return <header className="compose-header h-14 shrink-0 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-lg flex items-center justify-between gap-gutter-lg z-20">
    <div className="flex items-center gap-gutter-md">
      <Button type="button" onClick={onClose} variant="ghost" className="inline-flex items-center justify-center w-11 h-11 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container" aria-label={closeLabel}>
        <ArrowLeft className="compose-close-desktop" aria-hidden="true" />
        <X className="compose-close-mobile" aria-hidden="true" />
      </Button>
      <h1 className="font-headline text-title-md text-light-primary dark:text-dark-primary">{title}</h1>
    </div>
    <div className="compose-header-actions flex items-center gap-gutter-sm">
      <Button type="button" onClick={onDiscard} variant="secondary" className="compose-desktop-discard hidden md:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error dark:text-dark-error font-label text-label-md">
        <Trash2 size={16} aria-hidden="true" />{discardLabel}
      </Button>
      <Button type="button" onClick={onSave} variant="secondary" className="compose-desktop-save hidden md:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md" disabled={saving} aria-label={saveLabel}>
        <Save size={16} aria-hidden="true" /><span className="compose-desktop-save-label">{saveLabel}</span>
      </Button>
      <Button type="button" onClick={onAttach} variant="ghost" className="compose-mobile-attach inline-flex md:hidden items-center justify-center w-9 h-9 rounded" aria-label={attachLabel}><Paperclip aria-hidden="true" /></Button>
      <Button type="button" onClick={onSend} className="inline-flex items-center gap-gutter-sm px-gutter-md md:px-gutter-lg py-gutter-xs md:py-gutter-sm rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-md md:text-label-lg hover:opacity-90"><Send size={18} aria-hidden="true" /><span className="compose-send-label hidden md:inline">{sendLabel}</span><span className="sr-only md:hidden">{sendLabel}</span></Button>
    </div>
  </header>;
}

import type { Contact } from '../../types';
import { RecipientChips } from './RecipientChips';
import { composeIcons } from '../ui/icons';
import { useI18n } from '../../i18n';
import { useCompactLayout } from '../../app/useCompactLayout';

interface Props {
  contacts: Contact[]; to: string; cc: string; bcc: string; showCc: boolean; showBcc: boolean;
  onTo: (value: string) => void; onCc: (value: string) => void; onBcc: (value: string) => void;
  onCcToggle: () => void; onBccToggle: () => void;
  onContacts: (field: 'to' | 'cc' | 'bcc') => void; markDirty: () => void;
  labels: { to: string; cc: string; bcc: string; subject: string; contacts: string; recipientsPlaceholder: string; ccBcc: string; hideCc: string; hideBcc: string };
}

export function ComposeRecipients({ contacts, to, cc, bcc, showCc, showBcc, onTo, onCc, onBcc, onCcToggle, onBccToggle, onContacts, markDirty, labels }: Props) {
  const { t } = useI18n();
  const isCompact = useCompactLayout();
  const ContactIcon = composeIcons.contacts;
  const recipientPlaceholder = isCompact ? t('compose.addRecipientShort') : labels.recipientsPlaceholder;
  return <section className="px-gutter-lg py-[6px] border-b border-light-outline-variant dark:border-dark-outline-variant">
    <div className="flex items-center justify-between gap-gutter-md">
      <RecipientChips label={labels.to} value={to} placeholder={recipientPlaceholder} contacts={contacts} onChange={onTo} onDirty={markDirty} onContacts={() => onContacts('to')} contactsLabel={labels.contacts} />
      <div className="hidden desk:flex items-center gap-gutter-sm shrink-0">
        <button type="button" className="font-label text-label-sm text-light-tertiary-container dark:text-dark-tertiary hover:underline" onClick={onCcToggle}>{labels.cc}</button>
        <button type="button" className="font-label text-label-sm text-light-tertiary-container dark:text-dark-tertiary hover:underline" onClick={onBccToggle}>{labels.bcc}</button>
      </div>
      <button type="button" className="desk:hidden font-label text-label-sm text-light-tertiary-container" onClick={() => { if (!showCc) onCcToggle(); if (!showBcc) onBccToggle(); }}>{labels.ccBcc}</button>
      <button type="button" aria-label={labels.contacts} title={labels.contacts} className="desk:hidden inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant" onClick={() => onContacts('to')}><ContactIcon className="w-4 h-4" aria-hidden="true" /></button>
    </div>
    {showCc && <div className="flex items-center gap-gutter-md"><RecipientChips label={labels.cc} value={cc} contacts={contacts} onChange={onCc} onDirty={markDirty} onContacts={() => onContacts('cc')} contactsLabel={labels.contacts} /><button className="desk:hidden w-8 h-8 rounded" type="button" aria-label={labels.hideCc} onClick={onCcToggle}>×</button></div>}
    {showBcc && <div className="flex items-center gap-gutter-md"><RecipientChips label={labels.bcc} value={bcc} contacts={contacts} onChange={onBcc} onDirty={markDirty} onContacts={() => onContacts('bcc')} contactsLabel={labels.contacts} /><button className="desk:hidden w-8 h-8 rounded" type="button" aria-label={labels.hideBcc} onClick={onBccToggle}>×</button></div>}
  </section>;
}

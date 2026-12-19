import type { Contact } from '../../types';
import { RecipientChips } from './RecipientChips';

interface Props {
  contacts: Contact[]; to: string; cc: string; bcc: string; showCc: boolean; showBcc: boolean;
  onTo: (value: string) => void; onCc: (value: string) => void; onBcc: (value: string) => void;
  onCcToggle: () => void; onBccToggle: () => void;
  onContacts: (field: 'to' | 'cc' | 'bcc') => void; markDirty: () => void;
  mobile?: boolean;
  labels: { to: string; cc: string; bcc: string; subject: string; contacts: string; recipientsPlaceholder: string };
}

export function ComposeRecipients({ contacts, to, cc, bcc, showCc, showBcc, onTo, onCc, onBcc, onCcToggle, onBccToggle, onContacts, markDirty, labels, mobile = false }: Props) {
  return <section className="px-gutter-lg py-[6px] border-b border-light-outline-variant dark:border-dark-outline-variant">
    <div className="flex items-center justify-between gap-gutter-md">
      <RecipientChips label={labels.to} value={to} placeholder={mobile ? 'Añadir...' : labels.recipientsPlaceholder} contacts={contacts} onChange={onTo} onDirty={markDirty} onContacts={() => onContacts('to')} contactsLabel={labels.contacts} />
      <div className="hidden md:flex items-center gap-gutter-sm shrink-0">
        <button type="button" className="font-label text-label-sm text-light-tertiary-container dark:text-dark-tertiary hover:underline" onClick={onCcToggle}>CC</button>
        <button type="button" className="font-label text-label-sm text-light-tertiary-container dark:text-dark-tertiary hover:underline" onClick={onBccToggle}>CCO</button>
      </div>
      <button type="button" className="md:hidden font-label text-label-sm text-light-tertiary-container" onClick={() => { if (!showCc) onCcToggle(); if (!showBcc) onBccToggle(); }}>CC/CCO</button>
    </div>
    {showCc && <div className="flex items-center gap-gutter-md"><RecipientChips label={labels.cc} value={cc} contacts={contacts} onChange={onCc} onDirty={markDirty} onContacts={() => onContacts('cc')} contactsLabel={labels.contacts} /><button className="md:hidden" type="button" aria-label="Hide Cc" onClick={onCcToggle}>×</button></div>}
    {showBcc && <div className="flex items-center gap-gutter-md"><RecipientChips label={labels.bcc} value={bcc} contacts={contacts} onChange={onBcc} onDirty={markDirty} onContacts={() => onContacts('bcc')} contactsLabel={labels.contacts} /><button className="md:hidden" type="button" aria-label="Hide Bcc" onClick={onBccToggle}>×</button></div>}
  </section>;
}

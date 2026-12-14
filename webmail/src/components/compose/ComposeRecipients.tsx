import type { Contact } from '../../types';
import { RecipientChips } from './RecipientChips';
import { Button } from '../ui';

interface Props {
  contacts: Contact[]; to: string; cc: string; bcc: string; showCc: boolean; showBcc: boolean;
  subject: string; onTo: (value: string) => void; onCc: (value: string) => void; onBcc: (value: string) => void;
  onSubject: (value: string) => void; onCcToggle: () => void; onBccToggle: () => void;
  onContacts: (field: 'to' | 'cc' | 'bcc') => void; markDirty: () => void;
  labels: { to: string; cc: string; bcc: string; subject: string; contacts: string; recipientsPlaceholder: string };
}

export function ComposeRecipients(props: Props) {
  const { contacts, to, cc, bcc, showCc, showBcc, subject, onTo, onCc, onBcc, onSubject,
    onCcToggle, onBccToggle, onContacts, markDirty, labels } = props;
  return <section className="compose-recipients px-gutter-lg py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
    <div className="compose-row">
      <RecipientChips label={labels.to} value={to} placeholder={labels.recipientsPlaceholder} contacts={contacts} onChange={onTo} onDirty={markDirty} onContacts={() => onContacts('to')} contactsLabel={labels.contacts} />
      <Button type="button" variant="ghost" onClick={onCcToggle}>{labels.cc}</Button>
      <Button type="button" variant="ghost" onClick={onBccToggle}>{labels.bcc}</Button>
    </div>
    {showCc && <div className="compose-row"><RecipientChips label={labels.cc} value={cc} contacts={contacts} onChange={onCc} onDirty={markDirty} onContacts={() => onContacts('cc')} contactsLabel={labels.contacts} /></div>}
    {showBcc && <div className="compose-row"><RecipientChips label={labels.bcc} value={bcc} contacts={contacts} onChange={onBcc} onDirty={markDirty} onContacts={() => onContacts('bcc')} contactsLabel={labels.contacts} /></div>}
    <div className="compose-row compose-subject-row"><input className="subject-input" aria-label={labels.subject} placeholder={labels.subject} value={subject} onChange={(event) => { markDirty(); onSubject(event.target.value); }} /></div>
  </section>;
}

import { useState, type KeyboardEvent } from 'react';
import type { Contact } from '../../types';
import { useI18n } from '../../i18n';
import { isValidAddress, splitAddresses } from './recipients';

interface Props { label: string; value: string; contacts: Contact[]; onChange: (value: string) => void; onContacts: () => void; onDirty: () => void; placeholder?: string; }
export function RecipientChips({ label, value, contacts, onChange, onContacts, onDirty, placeholder }: Props) {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const chips = splitAddresses(value);
  const suggestions = contacts.filter((contact) => {
    const query = draft.toLowerCase();
    return query.length > 0 && contact.email.toLowerCase().includes(query) && !chips.includes(contact.email);
  }).slice(0, 6);
  const commit = (raw: string) => {
    const next = [...chips];
    splitAddresses(raw).forEach((address) => { if (!next.some((item) => item.toLowerCase() === address.toLowerCase())) next.push(address); });
    onDirty(); onChange(next.join(', ')); setDraft('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === ';') { event.preventDefault(); commit(draft); }
    if (event.key === 'Backspace' && !draft && chips.length) { onDirty(); onChange(chips.slice(0, -1).join(', ')); }
    if (event.key === 'ArrowDown' && suggestions.length) { event.preventDefault(); setDraft(suggestions[0].email); }
  };
  return <div className="compose-recipient-row">
    <span className="compose-recipient-label">{label}</span>
    <div className="compose-recipient-field">
      {chips.map((email) => <span className={`compose-chip ${isValidAddress(email) ? '' : 'compose-chip-invalid'}`} key={email}>
        {email}<button type="button" aria-label={`Remove ${email}`} onClick={() => { onDirty(); onChange(chips.filter((item) => item !== email).join(', ')); }}>×</button>
      </span>)}
      <input aria-label={label} value={draft} placeholder={placeholder} onChange={(event) => setDraft(event.target.value)} onKeyDown={onKeyDown}
        onPaste={(event) => { const text = event.clipboardData.getData('text'); if (/[;,\n]/.test(text)) { event.preventDefault(); commit(text); } }}
        onBlur={() => { if (draft.trim()) commit(draft); }} />
      {suggestions.length > 0 && <div className="compose-suggestions" role="listbox">{suggestions.map((contact) => <button type="button" key={contact.id} onMouseDown={(event) => event.preventDefault()} onClick={() => commit(contact.email)}>{contact.name || contact.email}<small>{contact.email}</small></button>)}</div>}
    </div>
    <button className="compose-contact-button" type="button" onClick={onContacts}>{t('compose.contacts')}</button>
  </div>;
}

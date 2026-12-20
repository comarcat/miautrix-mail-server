import { useState, type KeyboardEvent } from 'react';
import type { Contact } from '../../types';
import { useI18n } from '../../i18n';
import { isValidAddress, splitAddresses } from './recipients';
import { composeIcons } from '../ui/icons';

interface Props {
  label: string;
  value: string;
  contacts: Contact[];
  onChange: (value: string) => void;
  onContacts: () => void;
  onDirty: () => void;
  placeholder?: string;
  contactsLabel?: string;
}
export function RecipientChips({ label, value, contacts, onChange, onContacts, onDirty, placeholder, contactsLabel }: Props) {
  const { t } = useI18n();
  const ContactsIcon = composeIcons.contacts;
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
  return <div className="flex items-center gap-gutter-sm w-full min-h-7">
    <span className="w-14 shrink-0 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{label}</span>
    <div className="relative flex flex-1 items-center flex-wrap gap-gutter-sm min-h-7">
      {chips.map((email) => {
        const contact = contacts.find((item) => item.email.toLowerCase() === email.toLowerCase());
        const name = contact?.name || email;
        const initials = name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
        return <span className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0 rounded-full ${isValidAddress(email) ? 'bg-light-surface-container dark:bg-dark-surface-container-high' : 'bg-light-error-container text-light-error'} text-light-on-surface dark:text-dark-on-surface font-body text-body-sm`} key={email}>
        <span className="w-5 h-5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container inline-flex items-center justify-center font-label text-label-sm">{initials}</span>
        {contact?.name ? <span>{contact.name}</span> : <span className="font-mono text-mono-sm">{email}</span>}<span className="hidden desk:inline font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{contact ? email : ''}</span><button type="button" className="w-4 h-4 inline-flex items-center justify-center rounded-full text-light-on-surface-variant hover:text-light-error" aria-label={`${t('compose.removeRecipient')}: ${email}`} onClick={() => { onDirty(); onChange(chips.filter((item) => item !== email).join(', ')); }}>×</button>
      </span>; })}
      <input
        className="flex-1 min-w-20 bg-transparent border-none p-0 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
        aria-label={label}
        value={draft}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onPaste={(event) => {
          const text = event.clipboardData.getData('text');
          if (/[;,\n]/.test(text)) {
            event.preventDefault();
            commit(text);
          }
        }}
        onBlur={() => { if (draft.trim()) commit(draft); }} />
      {suggestions.length > 0 && <div className="absolute z-30 top-full left-0 grid w-full max-w-sm p-1 border border-light-outline-variant rounded-lg bg-light-surface-container-lowest shadow-lg" role="listbox">
        {suggestions.map((contact) => <button
          type="button"
          key={contact.id}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => commit(contact.email)}
        >{contact.name || contact.email}<small>{contact.email}</small></button>)}
      </div>}
    </div>
    <button className="hidden desk:inline-flex shrink-0 items-center gap-gutter-xs font-label text-label-sm text-light-tertiary-container dark:text-dark-tertiary hover:underline" type="button" onClick={onContacts}><ContactsIcon className="w-4 h-4" aria-hidden="true" />{contactsLabel ?? t('compose.contacts')}</button>
  </div>;
}

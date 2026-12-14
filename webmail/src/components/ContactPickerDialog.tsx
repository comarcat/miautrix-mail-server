import React, { useMemo, useState } from 'react';
import type { Contact } from '../types';
import { useI18n } from '../i18n';
import { Button, Dialog } from './ui';

type RecipientField = 'to' | 'cc' | 'bcc';

interface ContactPickerDialogProps {
  open: boolean;
  target: RecipientField;
  contacts: Contact[];
  currentValue: string;
  onApply: (emails: string[]) => void;
  onClose: () => void;
  title?: string;
  description?: string;
  contactFilter?: (contact: Contact) => boolean;
  noBackdrop?: boolean;
}

const isUserMailboxContact = (contact: Contact) => !contact.isService;

const parseEmails = (value: string) => new Set(
  value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean),
);

export const ContactPickerDialog: React.FC<ContactPickerDialogProps> = ({
  open,
  target,
  contacts,
  currentValue,
  onApply,
  onClose,
  title,
  description,
  contactFilter,
}) => {
  const { t } = useI18n();
  const fieldLabel = t(`compose.recipient${target[0].toUpperCase()}${target.slice(1)}` as 'compose.recipientTo' | 'compose.recipientCc' | 'compose.recipientBcc');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => parseEmails(currentValue));

  const uniqueContacts = useMemo(() => {
    const byEmail = new Map<string, Contact>();
    contacts.forEach((contact) => {
      if (!isUserMailboxContact(contact)) return;
      if (contactFilter && !contactFilter(contact)) return;
      const email = contact.email.trim().toLowerCase();
      if (email && !byEmail.has(email)) byEmail.set(email, { ...contact, email });
    });
    return [...byEmail.values()].sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
  }, [contacts, contactFilter]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return uniqueContacts;
    return uniqueContacts.filter((contact) => [
      contact.name,
      contact.email,
      contact.organization,
      contact.department,
      contact.book,
      contact.kind ?? '',
    ].some((value) => (value ?? '').toLowerCase().includes(q)));
  }, [search, uniqueContacts]);

  if (!open) return null;

  const toggle = (email: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const selectedCount = selected.size;

  return <Dialog open={open} title={title ?? t('contacts.selectFor', { field: fieldLabel })} ariaLabel={t('contacts.selectField', { field: fieldLabel })}
    onClose={onClose} className="contact-picker-dialog" initialFocus="first-control">
    <p>{description ?? t('contacts.chooseDirectory')}</p>
    <input className="ui-field contact-picker-search" type="text" placeholder={t('contacts.search')} value={search} onChange={(event) => setSearch(event.target.value)} />
    <div className="contact-picker-list">
      {filteredContacts.length === 0 && <div className="contact-picker-empty">{t('contacts.empty')}</div>}
      {filteredContacts.map((contact) => {
        const email = contact.email.trim().toLowerCase();
        const checked = selected.has(email);
        return <label key={email} className={`contact-picker-row ${checked ? 'selected' : ''}`}>
          <input type="checkbox" checked={checked} onChange={() => toggle(email)} />
          <div className="contact-picker-main"><div className="contact-picker-name">{contact.name || contact.email}</div>
            <div className="contact-picker-email">{contact.email}</div>
            {(contact.organization || contact.department) && <div className="contact-picker-meta">{[contact.organization, contact.department].filter(Boolean).join(' · ')}</div>}
          </div>
          <div className="contact-picker-badges"><span className="contact-picker-badge">{contact.book}</span>{contact.kind && <span className="contact-picker-badge muted">{contact.kind}</span>}</div>
        </label>;
      })}
    </div>
    <div className="ui-dialog-actions contact-picker-actions"><span>{t('contacts.selected', { count: selectedCount })}</span>
      <Button type="button" variant="secondary" onClick={onClose}>{t('contacts.cancel')}</Button>
      <Button type="button" onClick={() => onApply([...selected])}>{t('contacts.addSelected')}</Button>
    </div>
  </Dialog>;
};

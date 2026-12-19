import React, { useMemo, useState } from 'react';
import type { Contact } from '../types';
import { useI18n } from '../i18n';
import { Button, Checkbox, Dialog, TextField } from './ui';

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
    onClose={onClose} className="w-full max-w-xl" initialFocus="first-control">
    <div className="p-gutter-lg">
    <p className="mb-gutter-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{description ?? t('contacts.chooseDirectory')}</p>
    <TextField className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" type="search" aria-label={t('contacts.search')} placeholder={t('contacts.search')} value={search} onChange={(event) => setSearch(event.target.value)} />
    <div className="mt-gutter-md max-h-[50vh] overflow-y-auto">
      {filteredContacts.length === 0 && <div className="p-gutter-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.empty')}</div>}
      {filteredContacts.map((contact) => {
        const email = contact.email.trim().toLowerCase();
        const checked = selected.has(email);
        return <label key={email} className={`flex cursor-pointer items-center gap-gutter-md border-b border-light-outline-variant p-gutter-md dark:border-dark-outline-variant ${checked ? 'bg-light-surface-container-low dark:bg-dark-surface-container-low' : ''}`}>
          <Checkbox checked={checked} onChange={() => toggle(email)} />
          <div className="min-w-0 flex-1"><div className="truncate font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{contact.name || contact.email}</div>
            <div className="truncate font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{contact.email}</div>
            {(contact.organization || contact.department) && <div className="truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{[contact.organization, contact.department].filter(Boolean).join(' · ')}</div>}
          </div>
          <div className="flex flex-wrap justify-end gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><span>{contact.book}</span>{contact.kind && <span>{contact.kind}</span>}</div>
        </label>;
      })}
    </div>
    </div>
    <div className="flex items-center justify-end gap-gutter-sm border-t border-light-outline-variant p-gutter-lg dark:border-dark-outline-variant"><span className="mr-auto font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.selected', { count: selectedCount })}</span>
      <Button type="button" variant="secondary" onClick={onClose}>{t('contacts.cancel')}</Button>
      <Button type="button" onClick={() => onApply([...selected])}>{t('contacts.addSelected')}</Button>
    </div>
  </Dialog>;
};

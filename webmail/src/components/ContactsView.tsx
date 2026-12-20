import React, { useState } from 'react';
import { ArrowLeft, Building2, ChevronDown, Download, Mail, Pencil, Plus, Search, Trash2, UserRound } from 'lucide-react';
import { useI18n } from '../i18n';
import type { Contact } from '../types';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Dialog } from './ui/Dialog';
import { webmailClient } from './WebmailApiClient';
import { Button, TextField } from './ui';

interface ContactsViewProps {
  contacts: Contact[];
  onContactsChanged: (contacts: Contact[]) => void;
  onEmailContact: (email: string) => void;
}

type ContactForm = Pick<Contact, 'name' | 'email' | 'organization' | 'department' | 'phone'>;
const emptyForm: ContactForm = { name: '', email: '', organization: '', department: '', phone: '' };

export const ContactsView: React.FC<ContactsViewProps> = ({ contacts, onContactsChanged, onEmailContact }) => {
  const { t } = useI18n();
  const [selectedBook, setSelectedBook] = useState<'personal' | 'directory'>('personal');
  const [search, setSearch] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => contacts[0]?.id ?? null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Contact | null>(null);
  const [form, setForm] = useState<ContactForm>(emptyForm);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const personalContacts = contacts.filter((contact) => contact.book === 'personal' && !contact.isService && (!contact.kind || contact.kind === 'user'));
  const directoryContacts = contacts.filter((contact) => contact.book === 'directory' && !contact.isService && contact.kind === 'user');
  const bookContacts = selectedBook === 'personal' ? personalContacts : directoryContacts;
  const filteredContacts = (() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return bookContacts;
    return bookContacts.filter((contact) => [contact.name, contact.email, contact.organization ?? '', contact.department ?? ''].some((field) => field.toLocaleLowerCase().includes(query)));
  })();
  const selectedContact = filteredContacts.find((contact) => contact.id === selectedId) ?? filteredContacts[0] ?? null;
  const alphabetized = (() => {
    const groups = new Map<string, Contact[]>();
    [...filteredContacts].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'es')).forEach((contact) => {
      const letter = (contact.name || contact.email).trim().charAt(0).toLocaleUpperCase('es') || '#';
      groups.set(letter, [...(groups.get(letter) ?? []), contact]);
    });
    return [...groups.entries()];
  })();

  const selectBook = (book: 'personal' | 'directory') => {
    setSelectedBook(book);
    setSelectedId(null);
    setMobileDetailOpen(false);
    setSearch('');
  };

  const openCreate = () => {
    setSelectedBook('personal');
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setDialogOpen(true);
  };

  const openEdit = (contact: Contact) => {
    if (contact.book === 'directory' && !contact.canEdit) return;
    setEditing(contact);
    setForm({ name: contact.name, email: contact.email, organization: contact.organization ?? '', department: contact.department ?? '', phone: contact.phone ?? '' });
    setError('');
    setDialogOpen(true);
  };

  const closeForm = () => {
    if (busy) return;
    setDialogOpen(false);
    setEditing(null);
    setForm(emptyForm);
    setError('');
  };

  const reloadContacts = async () => {
    const response = await webmailClient.getContacts();
    onContactsChanged(response.data);
  };

  const saveContact = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.email.trim()) {
      setError(t('contacts.requiredEmail'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (editing?.book === 'directory') {
        if (!editing.canEdit) return;
        await webmailClient.updateDirectoryContact(editing.id, form);
      } else if (editing) {
        await webmailClient.updateContact(editing.id, form);
      } else {
        await webmailClient.createContact(form);
      }
      await reloadContacts();
      if (editing) setSelectedId(editing.id);
      setDialogOpen(false);
      setEditing(null);
      setForm(emptyForm);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('contacts.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteTarget.book !== 'personal') return;
    setBusy(true);
    try {
      await webmailClient.deleteContact(deleteTarget.id);
      await reloadContacts();
      setSelectedId(null);
      setMobileDetailOpen(false);
      setDeleteTarget(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('contacts.deleteFailed'));
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const initials = (contact: Contact) => contact.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase() ?? '').join('') || contact.email.slice(0, 1).toLocaleUpperCase();
  const canEdit = !!selectedContact && (selectedContact.book === 'personal' || selectedContact.canEdit);
  const downloadVCard = (contact: Contact) => {
    const escape = (value: string) => value.replace(/[\\,;]/g, '\\$&').replace(/\r?\n/g, '\\n');
    const data = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escape(contact.name || contact.email)}`, `EMAIL:${escape(contact.email)}`, contact.organization && `ORG:${escape(contact.organization)}`, contact.phone && `TEL:${escape(contact.phone)}`, 'END:VCARD'].filter(Boolean).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([data], { type: 'text/vcard;charset=utf-8' }));
    link.download = `${(contact.name || contact.email).replace(/[^\p{L}\p{N}-]+/gu, '-')}.vcf`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface" aria-label={t('contacts.title')}>
      <header className="sticky top-0 z-20 flex shrink-0 flex-col gap-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest px-gutter-lg py-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest md:hidden">
        <div className="flex items-center justify-between"><h1 className="m-0 font-headline text-title-md text-light-primary dark:text-dark-primary">{t('contacts.title')}</h1><button type="button" aria-label={t('contacts.searchLabel')} onClick={() => setMobileSearchOpen((open) => !open)} className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant"><Search size={19} aria-hidden="true" /></button></div>
        <div className="grid grid-cols-2 gap-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-xs" role="tablist" aria-label={t('contacts.addressBooks')}>
          <button role="tab" type="button" aria-selected={selectedBook === 'personal'} onClick={() => selectBook('personal')} className={`rounded px-gutter-sm py-gutter-xs font-label text-label-sm ${selectedBook === 'personal' ? 'bg-light-surface-container-low dark:bg-dark-surface-container-lowest text-light-primary shadow-sm dark:bg-dark-surface-container-lowest dark:text-dark-primary' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>{t('contacts.personal')} ({personalContacts.length})</button>
          <button role="tab" type="button" aria-selected={selectedBook === 'directory'} onClick={() => selectBook('directory')} className={`rounded px-gutter-sm py-gutter-xs font-label text-label-sm ${selectedBook === 'directory' ? 'bg-light-surface-container-low dark:bg-dark-surface-container-lowest text-light-primary shadow-sm dark:bg-dark-surface-container-lowest dark:text-dark-primary' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>{t('contacts.directory')} ({directoryContacts.length})</button>
        </div>
        {mobileSearchOpen && <label className="flex items-center gap-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-gutter-md py-gutter-xs dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><Search size={17} aria-hidden="true" /><input type="search" aria-label={t('contacts.searchLabel')} placeholder={t('contacts.search')} value={search} onChange={(event) => setSearch(event.target.value)} className="w-full border-none bg-transparent p-0 font-body text-body-sm focus:ring-0" /></label>}
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[260px_380px_minmax(0,1fr)]">
        <aside className="hidden min-h-0 flex-col justify-between gap-gutter-lg border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low md:flex">
          <div className="flex flex-col gap-gutter-lg">
          <button type="button" onClick={openCreate} className="inline-flex w-full items-center justify-center gap-gutter-sm rounded bg-light-secondary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-secondary hover:opacity-90 dark:bg-dark-secondary dark:text-dark-on-secondary"><Plus size={17} aria-hidden="true" />{t('contacts.new')}</button>
          <div className="flex items-center justify-between px-gutter-xs font-label text-label-sm uppercase tracking-wide text-light-on-surface-variant dark:text-dark-on-surface-variant"><span>{t('contacts.addressBooks')}</span><ChevronDown size={15} aria-hidden="true" /></div>
          <nav aria-label={t('contacts.addressBooks')} className="flex flex-col gap-gutter-xs">
            <button type="button" aria-pressed={selectedBook === 'personal'} onClick={() => selectBook('personal')} className={`flex items-center justify-between rounded px-gutter-md py-gutter-sm text-left font-label text-label-md ${selectedBook === 'personal' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary' : 'text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container'}`}><span className="flex items-center gap-gutter-sm"><UserRound size={17} aria-hidden="true" />{t('contacts.personal')}</span><span className="rounded bg-light-surface-container px-gutter-xs text-label-sm dark:bg-dark-surface-container">{personalContacts.length}</span></button>
            <button type="button" aria-pressed={selectedBook === 'directory'} onClick={() => selectBook('directory')} className={`flex items-center justify-between rounded px-gutter-md py-gutter-sm text-left font-label text-label-md ${selectedBook === 'directory' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary' : 'text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container'}`}><span className="flex items-center gap-gutter-sm"><Building2 size={17} aria-hidden="true" />{t('contacts.directory')}</span><span className="rounded bg-light-surface-container px-gutter-xs text-label-sm dark:bg-dark-surface-container">{directoryContacts.length}</span></button>
          </nav>
          <div><p className="px-gutter-xs font-label text-label-sm uppercase tracking-wide text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.groups')}</p><p className="px-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.groupsUnavailable')}</p></div>
          </div>
          <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md dark:border-dark-outline-variant"><button type="button" onClick={() => selectedContact && downloadVCard(selectedContact)} className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><Download size={15} />{t('contacts.exportVCard')}</button><p className="mt-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.importUnavailable')}</p></div>
        </aside>

        <div className={`${mobileDetailOpen ? 'hidden' : 'flex'} min-h-0 flex-col border-light-outline-variant dark:border-dark-outline-variant md:flex md:border-r dark:border-dark-outline-variant`}>
          <div className="hidden items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest md:flex"><span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{selectedBook === 'personal' ? t('contacts.booksPersonalCount', { count: personalContacts.length }) : t('contacts.booksDirectoryCount', { count: directoryContacts.length })}</span><span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">A–Z</span></div>
          <label className="mx-gutter-md my-gutter-md hidden items-center gap-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-gutter-md py-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-low md:flex">
            <Search size={17} className="shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" />
            <input type="search" aria-label={t('contacts.searchLabel')} placeholder={t('contacts.search')} value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 border-0 bg-transparent p-0 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-0 dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant" />
          </label>
          <div className="min-h-0 flex-1 divide-y divide-light-outline-variant dark:divide-dark-outline-variant overflow-y-auto bg-light-surface-container-low dark:bg-dark-surface-container-lowest dark:divide-dark-outline-variant dark:bg-dark-surface-container-lowest">
            {filteredContacts.length === 0 ? <p className="px-gutter-lg py-section text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.empty')}</p> : alphabetized.map(([letter, grouped]) => <section key={letter} aria-label={letter}>
              <h2 className="sr-only">{letter}</h2>
              {grouped.map((contact) => (
              <article key={contact.id} aria-current={selectedId === contact.id ? 'true' : undefined} className={`flex items-center gap-gutter-md px-gutter-md py-gutter-md ${selectedId === contact.id ? 'md:border-l-4 md:border-light-secondary md:bg-light-surface-container-high dark:bg-dark-surface-container-highest dark:md:bg-dark-surface-container-high' : 'hover:bg-light-surface-container-low dark:bg-dark-surface-container-low'}`}>
                <button type="button" onClick={() => { setSelectedId(contact.id); setMobileDetailOpen(true); }} className="flex min-w-0 flex-1 items-center gap-gutter-md rounded px-gutter-xs py-gutter-xs text-left hover:bg-light-surface-container-low dark:bg-dark-surface-container-low dark:hover:bg-dark-surface-container-low">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-label text-label-md text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">{initials(contact)}</span><span className="min-w-0"><span className="block truncate font-body text-title-sm text-light-on-surface dark:text-dark-on-surface">{contact.name || contact.email}</span><span className="block truncate font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{contact.email}</span><span className="hidden truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant md:block">{contact.organization}{contact.department ? ` · ${contact.department}` : ''}</span></span>
                </button>
                <button type="button" aria-label={t('contacts.emailContact', { name: contact.name || contact.email })} onClick={() => onEmailContact(contact.email)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-light-secondary hover:bg-light-surface-container-low dark:bg-dark-surface-container-low dark:text-dark-secondary dark:hover:bg-dark-surface-container-low"><Mail size={17} aria-hidden="true" /></button>
              </article>
            ))}</section>)}
          </div>
        </div>

        <main className={`${mobileDetailOpen ? 'flex' : 'hidden'} min-h-0 flex-col bg-light-surface-container-low dark:bg-dark-surface-container-lowest dark:bg-dark-surface-container-lowest md:flex`} aria-label={t('contacts.details')}>
          {selectedContact ? <>
            <div className="flex shrink-0 items-center justify-between gap-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-md dark:border-dark-outline-variant md:hidden">
              <button type="button" onClick={() => setMobileDetailOpen(false)} className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-primary dark:text-dark-primary md:hidden"><ArrowLeft size={17} aria-hidden="true" />{t('contacts.back')}</button>
              <span className="hidden font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant md:inline">{t('contacts.details')}</span>
              <div className="flex items-center gap-gutter-xs">
                <button type="button" onClick={() => onEmailContact(selectedContact.email)} aria-label={t('contacts.emailContact', { name: selectedContact.name || selectedContact.email })} className="inline-flex items-center gap-gutter-xs rounded bg-light-secondary px-gutter-md py-gutter-xs font-label text-label-md text-light-on-secondary hover:opacity-90 dark:bg-dark-secondary dark:text-dark-on-secondary"><Mail size={16} aria-hidden="true" /><span className="hidden sm:inline">Enviar correo</span></button>
                {canEdit && <button type="button" onClick={() => openEdit(selectedContact)} aria-label={t('contacts.edit')} className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-low"><Pencil size={17} aria-hidden="true" /></button>}
                <button type="button" onClick={() => downloadVCard(selectedContact)} aria-label={t('contacts.exportVCard')} title={t('contacts.exportVCard')} className="inline-flex h-9 w-9 items-center justify-center rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface-variant"><Download size={17} aria-hidden="true" /></button>
                {selectedContact.book === 'personal' && <button type="button" onClick={() => setDeleteTarget(selectedContact)} aria-label={t('contacts.delete')} className="inline-flex h-9 w-9 items-center justify-center rounded text-light-error hover:bg-light-error-container dark:text-dark-error dark:hover:bg-dark-error-container"><Trash2 size={17} aria-hidden="true" /></button>}
              </div>
            </div>
            {error && <p role="alert" className="mx-gutter-lg mt-gutter-md rounded bg-light-error-container px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container">{error}</p>}
            <div className="min-h-0 flex-1 overflow-y-auto px-gutter-lg py-gutter-xl">
              <div className="flex max-w-2xl items-center justify-between gap-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-lg text-left dark:border-dark-outline-variant">
                <div className="flex min-w-0 items-center gap-gutter-md">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-headline text-headline-lg text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">{initials(selectedContact)}</span>
                <div><h2 className="m-0 font-headline text-headline-md text-light-primary dark:text-dark-primary">{selectedContact.name || selectedContact.email}</h2>
                <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{[selectedContact.role || selectedContact.department, selectedContact.organization].filter(Boolean).join(' · ') || selectedContact.email}</p></div>
                {selectedContact.book === 'directory' && <span className="mt-gutter-md rounded-full bg-light-surface-container px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant">{t('contacts.directory')}</span>}
                </div>
                <div className="hidden shrink-0 items-center gap-gutter-sm md:flex">
                  <button type="button" onClick={() => onEmailContact(selectedContact.email)} aria-label={t('contacts.emailContact', { name: selectedContact.name || selectedContact.email })} className="inline-flex items-center gap-gutter-xs rounded bg-light-secondary px-gutter-md py-gutter-xs font-label text-label-md text-light-on-secondary hover:opacity-90 dark:bg-dark-secondary dark:text-dark-on-secondary"><Mail size={16} aria-hidden="true" /><span>Enviar correo</span></button>
                  {canEdit && <button type="button" onClick={() => openEdit(selectedContact)} aria-label={t('contacts.edit')} className="inline-flex h-9 w-9 items-center justify-center rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface-variant"><Pencil size={17} aria-hidden="true" /></button>}
                  <button type="button" onClick={() => downloadVCard(selectedContact)} aria-label={t('contacts.exportVCard')} className="inline-flex h-9 w-9 items-center justify-center rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface-variant"><Download size={17} aria-hidden="true" /></button>
                  {selectedContact.book === 'personal' && <button type="button" onClick={() => setDeleteTarget(selectedContact)} aria-label={t('contacts.delete')} className="inline-flex h-9 w-9 items-center justify-center rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-error hover:bg-light-error-container dark:border-dark-outline-variant dark:text-dark-error"><Trash2 size={17} aria-hidden="true" /></button>}
                </div>
              </div>
              <dl className="mx-auto mt-section grid max-w-2xl gap-gutter-md sm:grid-cols-2">
                <div className="flex items-start gap-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><Mail size={18} className="mt-0.5 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" /><div className="min-w-0"><dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.email')}</dt><dd className="mt-gutter-xs break-all font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">{selectedContact.email}</dd></div></div>
                {selectedContact.phone && <div className="flex flex-col gap-gutter-xs rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.phone')}</dt><dd className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">{selectedContact.phone}</dd></div>}
                {selectedContact.organization && !selectedContact.department && <div className="flex items-start gap-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><Building2 size={18} className="mt-0.5 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" /><div><dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.organization')}</dt><dd className="mt-gutter-xs font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{selectedContact.organization}</dd></div></div>}
                {selectedContact.department && <div className="flex flex-col gap-gutter-xs rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.companyDepartment')}</dt><dd className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{selectedContact.organization} · {selectedContact.department}</dd></div>}
                {selectedContact.birthday && <div className="flex flex-col gap-gutter-xs rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.birthday')}</dt><dd className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{selectedContact.birthday}</dd></div>}
                {selectedContact.address && <div className="col-span-2 flex flex-col gap-gutter-xs rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.address')}</dt><dd className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{selectedContact.address}</dd></div>}
              </dl>
            </div>
          </> : <div className="m-auto hidden max-w-sm flex-col items-center gap-gutter-md p-section text-center md:flex"><UserRound size={36} className="text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" /><p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.selectContact')}</p></div>}
        </main>
      </div>

      <button type="button" onClick={openCreate} className="fixed bottom-20 right-gutter-lg z-30 inline-flex items-center gap-gutter-sm rounded-lg bg-light-secondary px-gutter-lg py-gutter-md font-label text-label-lg text-light-on-secondary shadow-lg md:hidden"><Plus size={18} aria-hidden="true" />{t('contacts.mobileAdd')}</button>
      <Dialog open={dialogOpen} title={editing ? t('contacts.editTitle') : t('contacts.newTitle')} onClose={closeForm} initialFocus="first-control" className="w-full max-w-2xl">
        <form onSubmit={(event) => void saveContact(event)} className="max-h-[min(80vh,760px)] overflow-y-auto p-gutter-lg">
          <p className="mb-gutter-lg font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('contacts.formIntro')}</p>
          {error && <p role="alert" className="mb-gutter-md rounded bg-light-error-container px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container">{error}</p>}
          <div className="grid gap-gutter-md sm:grid-cols-2">
            {([['name', t('contacts.name')], ['email', t('contacts.email')], ['organization', t('contacts.organization')], ['department', t('contacts.department')], ['phone', t('contacts.phone')]] as const).map(([field, label]) => <label key={field} className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{label}<TextField autoComplete={field === 'email' ? 'email' : field === 'name' ? 'name' : 'off'} type={field === 'email' ? 'email' : 'text'} required={field === 'email'} value={form[field] ?? ''} onChange={(event) => setForm((current) => ({ ...current, [field]: event.target.value }))} className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/20 dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface dark:focus:border-dark-primary" /> </label>)}
          </div>
          <footer className="mt-gutter-xl flex justify-end gap-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md dark:border-dark-outline-variant"><Button variant="secondary" type="button" disabled={busy} onClick={closeForm}>{t('contacts.cancel')}</Button><Button type="submit" disabled={busy}>{busy ? t('contacts.saving') : editing ? t('contacts.save') : t('contacts.create')}</Button></footer>
        </form>
      </Dialog>
      <ConfirmDialog open={!!deleteTarget} title={t('contacts.deleteTitle')} message={t('contacts.deleteMessage', { name: deleteTarget?.name || deleteTarget?.email || '' })} confirmLabel={t('contacts.delete')} cancelLabel={t('contacts.cancel')} tone="danger" onCancel={() => setDeleteTarget(null)} onConfirm={confirmDelete} />
    </section>
  );
};


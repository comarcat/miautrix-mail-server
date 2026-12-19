import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Contact } from '../types';
import { ContactsView } from './ContactsView';
import { webmailClient } from './WebmailApiClient';

const alex: Contact = {
  id: 'personal-1', name: 'Alex Rivera', email: 'alex.rivera@example.test', organization: 'Miautrix', department: 'Design', phone: '+1 555 0100', book: 'personal',
};
const casey: Contact = {
  id: 'directory-1', name: 'Casey Quinn', email: 'casey.quinn@example.test', organization: 'Miautrix', department: 'Engineering', phone: '', book: 'directory', kind: 'user', canEdit: false,
};

function renderContacts(contacts: Contact[] = [alex, casey]) {
  const onContactsChanged = vi.fn();
  const onEmailContact = vi.fn();
  return { ...render(<ContactsView contacts={contacts} onContactsChanged={onContactsChanged} onEmailContact={onEmailContact} />), onContactsChanged, onEmailContact };
}

describe('ContactsView', () => {
  it('shows contact details and keeps the company directory read-only unless canEdit is granted', () => {
    renderContacts();
    expect(screen.getByRole('heading', { name: 'Alex Rivera' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /directory/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /casey quinn/i })[0]);
    expect(screen.getByRole('heading', { name: 'Casey Quinn' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit contact/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('groups contacts by initial and provides a mobile detail back action', () => {
    renderContacts();
    expect(screen.getByRole('heading', { name: 'A', level: 2 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /directory/i }));
    expect(screen.getByRole('heading', { name: 'C', level: 2 })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /casey quinn/i })[0]);
    expect(screen.getByRole('button', { name: /back to contacts/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back to contacts/i }));
    expect(screen.getByRole('heading', { name: 'C', level: 2 })).toBeInTheDocument();
  });

  it('creates a personal contact through the existing API', async () => {
    vi.spyOn(webmailClient, 'createContact').mockResolvedValue({ data: { ...alex, id: 'created-1' } });
    vi.spyOn(webmailClient, 'getContacts').mockResolvedValue({ data: [alex, casey] });
    renderContacts();

    fireEvent.click(screen.getByRole('button', { name: /new contact/i }));
    const dialog = await screen.findByRole('dialog', { name: /new contact/i });
    fireEvent.change(within(dialog).getByLabelText(/name/i), { target: { value: 'Morgan Lee' } });
    fireEvent.change(within(dialog).getByLabelText(/email/i), { target: { value: 'morgan@example.test' } });
    fireEvent.change(within(dialog).getByLabelText(/organization/i), { target: { value: 'Miautrix' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /create contact|crear contacto/i }));

    await waitFor(() => expect(webmailClient.createContact).toHaveBeenCalledWith(expect.objectContaining({ name: 'Morgan Lee', email: 'morgan@example.test', organization: 'Miautrix' })));
    expect(webmailClient.getContacts).toHaveBeenCalled();
  });

  it('updates a directory contact only when the existing API marks it editable', async () => {
    const editableCasey = { ...casey, canEdit: true };
    const update = vi.spyOn(webmailClient, 'updateDirectoryContact').mockResolvedValue({ data: editableCasey });
    vi.spyOn(webmailClient, 'getContacts').mockResolvedValue({ data: [alex, editableCasey] });
    renderContacts([alex, editableCasey]);
    fireEvent.click(screen.getByRole('tab', { name: /directory/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /casey quinn/i })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /edit contact/i })[0]);
    const dialog = await screen.findByRole('dialog', { name: /edit contact/i });
    fireEvent.change(within(dialog).getByLabelText(/organization/i), { target: { value: 'Miautrix Labs' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /save changes|guardar cambios/i }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(casey.id, expect.objectContaining({ organization: 'Miautrix Labs' })));
  });

  it('requires confirmation before deleting a personal contact', async () => {
    const remove = vi.spyOn(webmailClient, 'deleteContact').mockResolvedValue();
    vi.spyOn(webmailClient, 'getContacts').mockResolvedValue({ data: [casey] });
    renderContacts();
    fireEvent.click(screen.getAllByRole('button', { name: /delete|eliminar/i })[0]);
    const confirm = await screen.findByRole('dialog', { name: /delete contact|eliminar contacto/i });
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole('button', { name: /delete|eliminar/i }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith(alex.id));
  });
});

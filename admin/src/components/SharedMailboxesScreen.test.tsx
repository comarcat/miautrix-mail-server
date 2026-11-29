import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AdminApiClient } from '../api/client';
import { SharedMailbox } from '../types';
import { SharedMailboxesScreen } from './SharedMailboxesScreen';

const mailbox = (id: string, email: string): SharedMailbox => ({
  id,
  email,
  name: id,
  mailbox_quota_bytes: 1000,
  mailbox_used_bytes: 0,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  delegates: [],
});
describe('SharedMailboxesScreen domain filter', () => {
  let client: AdminApiClient;
  beforeEach(() => {
    client = new AdminApiClient('http://test');
    vi.restoreAllMocks();
    vi.spyOn(client, 'getSharedMailboxes').mockResolvedValue({
      data: [
        mailbox('one', 'support@example.com'),
        mailbox('two', 'sales@other.test'),
      ],
    });
    vi.spyOn(client, 'getUsers').mockResolvedValue({ data: [] });
  });
  it('shows only mailboxes in the selected domain', async () => {
    render(
      <SharedMailboxesScreen client={client} domainFilter="example.com" />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('shared-mailbox-row-one')).toBeInTheDocument(),
    );
    expect(
      within(screen.getByTestId('shared-mailbox-row-one')).getByText(
        'support@example.com',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('shared-mailbox-row-two'),
    ).not.toBeInTheDocument();
  });

  it('lists shared folders, previews a move, and requires the folder name to delete', async () => {
    vi.spyOn(client, 'getUsers').mockResolvedValue({ data: [{
      id: 'user-1', mailbox_id: 'user-mailbox', email: 'user@example.com', name: 'User',
      is_active: true, role: 'member', mailbox_quota_bytes: 1000, mailbox_used_bytes: 0,
      created_at: '', must_change_password: false, is_service: false, mailbox_kind: 'user',
    }] });
    vi.spyOn(client, 'getSharedFolders').mockResolvedValue({ data: [{
      id: 'folder-1', mailbox_id: 'one', name: 'Projects', path: 'Projects',
      message_count: 2, origin: 'converted_user', parent_id: null,
    }] });
    vi.spyOn(client, 'moveSharedFolder').mockResolvedValue({ data: {
      folder_count: 1, message_count: 2, dry_run: true,
    } });
    vi.spyOn(client, 'deleteSharedFolder').mockResolvedValue(undefined);
    render(<SharedMailboxesScreen client={client} />);
    await screen.findByTestId('shared-mailbox-row-one');
    fireEvent.click(screen.getAllByRole('button', { name: 'Folders' })[0]);
    expect(await screen.findByText('converted_user')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Move to user mailbox'), { target: { value: 'user-mailbox' } });
    fireEvent.click(screen.getByRole('button', { name: 'Preview move' }));
    expect(await screen.findByText(/Preview: 1 folders, 2 messages/)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Move shared folder' })).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete shared folder' });
    const deleteButton = within(dialog).getByRole('button', { name: 'Delete' });
    expect(deleteButton).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Type Projects to continue'), { target: { value: 'Projects' } });
    expect(deleteButton).toBeEnabled();
  });
});

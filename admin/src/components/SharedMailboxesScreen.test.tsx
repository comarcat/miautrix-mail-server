import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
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
});

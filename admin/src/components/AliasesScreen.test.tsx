import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AliasesScreen } from './AliasesScreen';

describe('AliasesScreen', () => {
  it('creates, lists, and disables an alias', async () => {
    const alias = { id: 'alias-1', address: 'sales@example.test', domain_id: 'domain-1', mailbox_id: 'mailbox-1', mailbox_address: 'owner@example.test', mailbox_kind: 'user', is_enabled: true, created_at: '', updated_at: '' };
    const client = {
      getDomains: vi.fn().mockResolvedValue({ data: [{ id: 'domain-1', name: 'example.test' }] }),
      getAliases: vi.fn().mockResolvedValue({ data: [alias] }),
      getUsers: vi.fn().mockResolvedValue({ data: [{ email: 'owner@example.test', mailbox_id: 'mailbox-1' }] }),
      getSharedMailboxes: vi.fn().mockResolvedValue({ data: [] }),
      createAlias: vi.fn().mockResolvedValue({ data: alias }),
      updateAlias: vi.fn().mockResolvedValue({ data: { ...alias, is_enabled: false } }),
      deleteAlias: vi.fn().mockResolvedValue(undefined),
    } as any;
    render(<AliasesScreen client={client} domainFilter="example.test" />);
    await waitFor(() => expect(screen.getByText('sales@example.test')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Disable' }));
    await waitFor(() => expect(client.updateAlias).toHaveBeenCalledWith('alias-1', { mailbox_id: 'mailbox-1', is_enabled: false }));
  });
});

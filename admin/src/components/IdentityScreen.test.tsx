import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { IdentityScreen } from './IdentityScreen';

const { getIdentityStatus, getMfaUsers, resetUserMfa } = vi.hoisted(() => ({ getIdentityStatus: vi.fn(), getMfaUsers: vi.fn(), resetUserMfa: vi.fn() }));
vi.mock('../api/client', () => ({ apiClient: { getIdentityStatus, getMfaUsers, resetUserMfa } }));

describe('IdentityScreen', () => {
  beforeEach(() => { getIdentityStatus.mockReset(); getMfaUsers.mockReset(); resetUserMfa.mockReset(); });

  it('renders local identity state and unavailable external providers', async () => {
    getIdentityStatus.mockResolvedValue({ data: {
      local_accounts: 7,
      mfa_enforced_domains: 2,
      users_with_mfa: null,
      app_passwords: 4,
      external_providers: 'not_available',
    } });
    getMfaUsers.mockResolvedValue({ data: [{ user_id: 'user-1', email: 'mfa@example.test', enabled: true, enabled_at: '2026-12-12T00:00:00Z' }] });
    render(<IdentityScreen />);
    expect(await screen.findByText('7')).toBeInTheDocument();
    expect(screen.getByText('Not tracked')).toBeInTheDocument();
    expect(screen.getByText('not available in this version')).toBeInTheDocument();
    expect(screen.queryByText('miautrix.onmicrosoft.com')).not.toBeInTheDocument();
    expect(screen.queryByText('42 active federated accounts')).not.toBeInTheDocument();
    expect(await screen.findByText('mfa@example.test')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset MFA' })[1]);
    expect(resetUserMfa).toHaveBeenCalledWith('user-1');
  });
});

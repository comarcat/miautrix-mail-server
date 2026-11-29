import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { IdentityScreen } from './IdentityScreen';

const { getIdentityStatus } = vi.hoisted(() => ({ getIdentityStatus: vi.fn() }));
vi.mock('../api/client', () => ({ apiClient: { getIdentityStatus } }));

describe('IdentityScreen', () => {
  beforeEach(() => getIdentityStatus.mockReset());

  it('renders local identity state and unavailable external providers', async () => {
    getIdentityStatus.mockResolvedValue({ data: {
      local_accounts: 7,
      mfa_enforced_domains: 2,
      users_with_mfa: null,
      app_passwords: 4,
      external_providers: 'not_available',
    } });
    render(<IdentityScreen />);
    expect(await screen.findByText('7')).toBeInTheDocument();
    expect(screen.getByText('Not tracked')).toBeInTheDocument();
    expect(screen.getByText('not available in this version')).toBeInTheDocument();
    expect(screen.queryByText('miautrix.onmicrosoft.com')).not.toBeInTheDocument();
    expect(screen.queryByText('42 active federated accounts')).not.toBeInTheDocument();
  });
});

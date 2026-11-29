import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { apiClient } from '../api/client';
import { Layout } from './Layout';

describe('Layout version footer', () => {
  const props = { activeScreen: 'dashboard' as const, onNavigate: vi.fn(), children: null };

  it('renders the version, short SHA and build date tooltip', async () => {
    vi.spyOn(apiClient, 'getSystemVersion').mockResolvedValue({
      data: { version: '2.5.0', release_id: 'r1', git_sha: 'abcdef012345', built_at_utc: '2026-11-28T12:00:00Z' },
    });
    render(<Layout {...props} />);
    const footer = await screen.findByText('v2.5.0 · abcdef0');
    expect(footer).toHaveAttribute('title', '2026-11-28T12:00:00Z');
  });

  it('renders dev when version values are dev', async () => {
    vi.spyOn(apiClient, 'getSystemVersion').mockResolvedValue({
      data: { version: 'dev', release_id: 'dev', git_sha: 'dev', built_at_utc: 'dev' },
    });
    render(<Layout {...props} />);
    await waitFor(() => expect(screen.getByText('dev')).toBeInTheDocument());
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DashboardScreen } from './DashboardScreen';

const { getDashboardSummary } = vi.hoisted(() => ({ getDashboardSummary: vi.fn() }));
vi.mock('../api/client', () => ({ apiClient: { getDashboardSummary } }));

describe('DashboardScreen', () => {
  beforeEach(() => getDashboardSummary.mockReset());

  it('shows the C9 delivered count and an em dash when no attempts exist', async () => {
    getDashboardSummary.mockResolvedValue({ data: {
      active_queued: 0,
      retrying: 0,
      dead_letters: 0,
      delivered24h: 6,
      quarantined24h: 0,
      spam_blocked24h: 0,
      system_health: 'Optimal',
      uptime_seconds: 10,
      tenant_count: 1,
      transport_breakdown: [{
        transport_mode: 'all',
        active_queued: 0,
        retrying: 0,
        dead_letters: 0,
        outbound_delivered24h: 2,
        outbound_delivered_total: 2,
        successful_attempts24h: 0,
        failed_attempts24h: 0,
        total_attempts24h: 0,
        retry_attempts24h: 0,
        delivery_success_rate24h: null,
      }],
    } });
    render(<DashboardScreen />);
    expect(await screen.findByText('6')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

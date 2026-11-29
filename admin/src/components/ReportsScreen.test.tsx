import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReportsScreen } from './ReportsScreen';

const { getReportSummary, downloadReport } = vi.hoisted(() => ({
  getReportSummary: vi.fn(),
  downloadReport: vi.fn(),
}));
vi.mock('../api/client', () => ({ apiClient: { getReportSummary, downloadReport } }));

describe('ReportsScreen', () => {
  beforeEach(() => {
    getReportSummary.mockReset();
    downloadReport.mockReset();
  });

  it('shows the empty state without invented totals', async () => {
    getReportSummary.mockResolvedValue({ data: {
      range: '7d', from: '2026-11-21T00:00:00Z', to: '2026-11-28T00:00:00Z',
      totals: { inbound: 0, outbound: 0, delivered: 0, deferred: 0, bounced: 0, rejected: 0, spam: 0, quarantined: 0 },
      series: [],
    } });
    render(<ReportsScreen />);
    expect(await screen.findAllByText('No data yet')).toHaveLength(2);
    expect(screen.getAllByText('0').length).toBeGreaterThan(0);
    expect(screen.queryByText('12,450')).not.toBeInTheDocument();
  });

  it('renders API totals and uses the selected range', async () => {
    getReportSummary.mockResolvedValue({ data: {
      range: '7d', from: '2026-11-21T00:00:00Z', to: '2026-11-28T00:00:00Z',
      totals: { inbound: 3, outbound: 2, delivered: 4, deferred: 1, bounced: 1, rejected: 0, spam: 2, quarantined: 1 },
      series: [{ day: '2026-11-28', inbound: 3, outbound: 2, delivered: 4, bounced: 1, rejected: 0, spam: 2 }],
    } });
    render(<ReportsScreen />);
    await waitFor(() => expect(screen.getByText('5')).toBeInTheDocument());
    expect(screen.queryByText('No data yet')).not.toBeInTheDocument();
    expect(getReportSummary).toHaveBeenCalledWith('7d');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(downloadReport).toHaveBeenCalledWith('7d', 'csv'));
  });
});

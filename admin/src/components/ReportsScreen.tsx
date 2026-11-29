import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { ReportSummary } from '../types';

const ranges = [
  { id: '24h', label: 'Last 24 Hours' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: '90d', label: 'Last 90 Days' },
];

export const ReportsScreen: React.FC = () => {
  const [timeframe, setTimeframe] = useState('7d');
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient.getReportSummary(timeframe)
      .then((response) => { if (active) setSummary(response.data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load reports.'); });
    return () => { active = false; };
  }, [timeframe]);

  const totals = summary?.totals;
  const empty = totals && Object.values(totals).every((value) => value === 0);
  const metrics = [
    ['Total Messages Processed', totals ? totals.inbound + totals.outbound : undefined],
    ['Successful Deliveries', totals?.delivered],
    ['Spam Blocked / Filtered', totals?.spam],
    ['Hard Bounce / Rejected', totals ? totals.bounced + totals.rejected : undefined],
  ] as const;
  const maxVolume = Math.max(1, ...(summary?.series.map((day) => day.inbound + day.outbound) ?? []));

  const exportReport = async (format: 'csv' | 'json') => {
    try {
      await apiClient.downloadReport(timeframe, format);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to export report.');
    }
  };

  return (
    <div className="screen-container reports-screen" data-testid="reports-screen">
      <div className="screen-header">
        <div className="header-titles">
          <h1 className="screen-title">Traffic Analytics &amp; Delivery Reports</h1>
          <p className="screen-desc">Tenant message volume and security filtering activity.</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={() => void exportReport('csv')}>Export CSV</button>
          <button className="btn btn-primary" onClick={() => void exportReport('json')}>Export JSON</button>
        </div>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="card filter-bar">
        <div className="chip-group" role="tablist" aria-label="Timeframe selector">
          {ranges.map((range) => (
            <button key={range.id} role="tab" aria-selected={timeframe === range.id}
              className={`chip ${timeframe === range.id ? 'chip-active' : ''}`} onClick={() => setTimeframe(range.id)}>
              {range.label}
            </button>
          ))}
        </div>
      </div>

      <div className="metrics-grid">
        {metrics.map(([label, value]) => (
          <div className="card metric-card" key={label}>
            <span className="metric-label">{label}</span>
            <span className="metric-value" style={{ fontSize: '24px' }}>{value === undefined ? '—' : value.toLocaleString()}</span>
          </div>
        ))}
      </div>

      <div className="dashboard-row">
        <div className="card flex-2">
          <h2 className="card-title">Daily Delivery Throughput</h2>
          <p className="card-subtitle">Inbound and outbound queue activity</p>
          {empty && <p className="cell-dim">No data yet</p>}
          {!empty && summary?.series.length ? (
            <div className="chart-placeholder">
              <div className="bar-group">
                {summary.series.map((day) => {
                  const total = day.inbound + day.outbound;
                  const height = `${Math.max(total > 0 ? 4 : 0, (total / maxVolume) * 100)}%`;
                  return <div key={day.day} className="bar-track">
                    <div className="bar-fill" style={{ height }} title={`${day.day}: ${total}`} />
                    <span className="bar-label">{day.day.slice(5)}</span>
                  </div>;
                })}
              </div>
            </div>
          ) : null}
        </div>
        <div className="card flex-1">
          <h2 className="card-title">Security &amp; Quarantine Breakdown</h2>
          <p className="card-subtitle">Spam, quarantine, and deferred queue items</p>
          {empty && <p className="cell-dim">No data yet</p>}
          {!empty && totals && <div className="status-list" style={{ marginTop: '12px' }}>
            <div className="status-item">
              <span className="status-item-label">Spam</span>
              <span className="cell-emphasis cell-mono">{totals.spam.toLocaleString()}</span>
            </div>
            <div className="status-item">
              <span className="status-item-label">Quarantined</span>
              <span className="cell-emphasis cell-mono">{totals.quarantined.toLocaleString()}</span>
            </div>
            <div className="status-item">
              <span className="status-item-label">Deferred</span>
              <span className="cell-emphasis cell-mono">{totals.deferred.toLocaleString()}</span>
            </div>
          </div>}
        </div>
      </div>
    </div>
  );
};

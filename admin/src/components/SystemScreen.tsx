import React, { useState, useEffect, useCallback } from 'react';
import { SystemInfo, DashboardSummary, ApiResponse } from '../types';
import { AdminApiClient, apiClient as defaultClient } from '../api/client';

interface SystemScreenProps {
  client?: AdminApiClient;
}

export const SystemScreen: React.FC<SystemScreenProps> = ({ client = defaultClient }) => {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSystemData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [infoRes, summaryRes]: [ApiResponse<SystemInfo>, ApiResponse<DashboardSummary>] = await Promise.all([
        client.getSystemInfo(),
        client.getDashboardSummary(),
      ]);
      setInfo(infoRes.data);
      setSummary(summaryRes.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch system telemetry');
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    fetchSystemData();
  }, [fetchSystemData]);

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m ${seconds % 60}s`;
  };

  const unknown = 'Unknown';

  return (
    <div className="screen-container system-screen" data-testid="system-screen">
      <div className="screen-header">
        <div className="header-titles">
          <h1 className="screen-title">System Vitals & Infrastructure</h1>
          <p className="screen-desc">
            Monitor .NET 10 core runtime performance, PostgreSQL database pool, local storage allocation, and background mail daemons.
          </p>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={fetchSystemData} title="Refresh telemetry">
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button className="alert-close" onClick={() => setError(null)}>✕</button>
        </div>
      )}

      {loading && !info ? (
        <div className="loading-state" data-testid="system-loading">
          <div className="spinner" />
          <p>Gathering system telemetry...</p>
        </div>
      ) : (
        <>
          {/* Key Metrics Grid */}
          <div className="metrics-grid">
            <div className="card metric-card">
              <span className="metric-label">System Health</span>
              <span className="metric-value text-success" style={{ fontSize: '22px' }}>
                {summary?.system_health || unknown}
              </span>
              <span className="metric-sub">All core protocols listening</span>
            </div>

            <div className="card metric-card">
              <span className="metric-label">Daemon Uptime</span>
              <span className="metric-value" style={{ fontSize: '22px' }}>
                {info ? formatUptime(info.uptime_seconds) : unknown}
              </span>
              <span className="metric-sub">Continuous mail delivery</span>
            </div>

            <div className="card metric-card">
              <span className="metric-label">CPU Cores</span>
              <span className="metric-value" style={{ fontSize: '22px' }}>
                {info?.cpu_cores ?? unknown}
              </span>
              <span className="metric-sub">Available processor cores</span>
            </div>

            <div className="card metric-card">
              <span className="metric-label">Managed Tenants</span>
              <span className="metric-value" style={{ fontSize: '22px' }}>
                {summary?.tenant_count ?? unknown}
              </span>
              <span className="metric-sub">Strict tenant isolation active</span>
            </div>
          </div>

          <div className="dashboard-row">
            {/* Runtime & Server Specs */}
            <div className="card flex-1">
              <h2 className="card-title">Runtime & Host Environment</h2>
              <p className="card-subtitle">Underlying operating platform and execution engine</p>

              <div className="status-list">
                <div className="status-item">
                  <span className="status-item-label">Miautrix Mail Server Version</span>
                  <span className="cell-emphasis cell-mono">{info?.version || unknown}</span>
                </div>
                <div className="status-item">
                  <span className="status-item-label">Runtime Framework</span>
                  <span className="badge badge-info">{info?.runtime || unknown}</span>
                </div>
                <div className="status-item">
                  <span className="status-item-label">Database Engine</span>
                  <span className="cell-emphasis cell-mono">{unknown}</span>
                </div>
                <div className="status-item">
                  <span className="status-item-label">Database Connection Status</span>
                  <span className="badge badge-neutral">{unknown}</span>
                </div>
                <div className="status-item">
                  <span className="status-item-label">Host Operating System</span>
                  <span className="cell-dim">{info?.os || unknown}</span>
                </div>
              </div>
            </div>

            {/* Storage Utilization */}
            <div className="card flex-1">
              <h2 className="card-title">Storage Allocation</h2>
              <p className="card-subtitle">Storage telemetry is unavailable</p>

              <div className="status-list" style={{ marginTop: '16px' }}>
                <div className="status-item">
                  <span className="status-item-label">Primary Mailbox Partition</span>
                  <span className="cell-dim">{unknown}</span>
                </div>
                <div className="status-item"><span className="status-item-label">Message Blob Storage</span><span className="cell-dim">{unknown}</span></div>
                <div className="status-item">
                  <span className="status-item-label">Search Index (Full-Text)</span>
                  <span className="cell-dim">{unknown}</span>
                </div>
                <div className="status-item"><span className="status-item-label">Database WAL &amp; Logs</span><span className="cell-dim">{unknown}</span></div>
              </div>
            </div>
          </div>

          {/* Subsystem Health Status Table */}
          <div className="card">
            <h2 className="card-title">Daemon Subsystem Topology</h2>
            <p className="card-subtitle">Individual status and socket listeners for all core mail transports</p>

            <div className="table-responsive" style={{ marginTop: '12px' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Subsystem</th>
                    <th>Protocol / Port</th>
                    <th>Security Transport</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    'Inbound SMTP Receiver',
                    'Secure IMAP4 Server',
                    'JMAP & Management REST API',
                    'Outbound Queue Dispatcher',
                    'Anti-Spam Provider',
                    'Malware Scanner',
                  ].map((name) => (
                    <tr key={name}>
                      <td className="cell-emphasis">{name}</td>
                      <td className="cell-mono">{unknown}</td>
                      <td><span className="badge badge-neutral">{unknown}</span></td>
                      <td><span className="badge badge-neutral">{unknown}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

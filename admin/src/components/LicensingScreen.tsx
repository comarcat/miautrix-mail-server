import React, { useCallback, useEffect, useState } from 'react';
import { LicensingInfo, ApiResponse } from '../types';
import { AdminApiClient, apiClient as defaultClient } from '../api/client';
import { useConfirmDialog } from './common/useConfirmDialog';

interface LicensingScreenProps { client?: AdminApiClient; }

export const LicensingScreen: React.FC<LicensingScreenProps> = ({ client = defaultClient }) => {
  const { ask, dialog } = useConfirmDialog();
  const [license, setLicense] = useState<LicensingInfo | null>(null);
  const [key, setKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const response: ApiResponse<LicensingInfo> = await client.getLicensing();
      setLicense(response.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load licensing status.');
    } finally { setLoading(false); }
  }, [client]);

  useEffect(() => { void refresh(); }, [refresh]);

  const act = async (operation: () => Promise<ApiResponse<LicensingInfo>>) => {
    setBusy(true); setError(null);
    try { const response = await operation(); setLicense(response.data); }
    catch (err) { setError(err instanceof Error ? err.message : 'The licensing request failed.'); }
    finally { setBusy(false); }
  };

  const activate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!key.trim()) return;
    const submittedKey = key;
    setKey('');
    await act(() => client.activateLicense(submittedKey));
  };

  const cap = license?.max_users == null ? 'Unlimited' : license.max_users.toLocaleString();
  const expiry = license?.subscription_expiry_utc ? new Date(license.subscription_expiry_utc).toLocaleString() : '—';

  return <div className="screen-container licensing-screen" data-testid="licensing-screen">
    {dialog}
    <div className="screen-header"><div className="header-titles">
      <h1 className="screen-title">Licensing</h1>
      <p className="screen-desc">Manage the license for this installation.</p>
    </div><div className="header-actions">
      <button className="btn btn-secondary" onClick={() => void refresh()} disabled={busy}>Refresh</button>
    </div></div>

    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {license?.pending_review && <div className="alert alert-warning" role="status">This activation is pending review. The previous verified license remains in effect.</div>}
    {license?.last_result_code === 'Unreachable' && <div className="alert alert-warning" role="status">The licensing service is unreachable. Mail continues using the last verified license during its grace period.</div>}
    {license?.status.toLowerCase() === 'suspended' && <div className="alert alert-error" role="alert">Service suspended — contact your administrator.</div>}

    {loading ? <div className="loading-state"><div className="spinner" /><p>Loading license status…</p></div> : <>
      <div className="metrics-grid">
        <div className="card metric-card"><span className="metric-label">Edition</span><span className="metric-value">{license?.edition ?? 'Community'}</span></div>
        <div className="card metric-card"><span className="metric-label">Status</span><span className="metric-value">{license?.status ?? 'Community'}</span></div>
        <div className="card metric-card"><span className="metric-label">User mailboxes</span><span className="metric-value">{license?.active_user_mailboxes ?? 0} / {cap}</span></div>
        <div className="card metric-card"><span className="metric-label">Subscription expiry</span><span className="metric-value" style={{ fontSize: '16px' }}>{expiry}</span></div>
      </div>

      <div className="dashboard-row">
        <section className="card flex-1"><h2 className="card-title">License key</h2>
          <p className="card-subtitle">{license?.masked_key ? `Stored key: ${license.masked_key}` : 'No license key is stored.'}</p>
          <form onSubmit={(event) => void activate(event)} style={{ display: 'flex', gap: 12, marginTop: 16 }}>
            <input aria-label="License key" type="password" autoComplete="new-password" value={key}
              onChange={(event) => setKey(event.target.value)} className="form-input" placeholder="Enter license key" />
            <button className="btn btn-primary" type="submit" disabled={busy || !key.trim()}>Activate</button>
          </form>
          <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
            <button className="btn btn-secondary" disabled={busy || !license?.masked_key} onClick={() => void act(() => client.checkinLicense())}>Check in now</button>
            <button className="btn btn-secondary" disabled={busy || !license?.masked_key}
              onClick={async () => {
                const confirmed = await ask({
                  title: 'Deactivate license',
                  message: 'Deactivate the license on this installation? Mailbox data will remain unchanged.',
                  tone: 'danger',
                });
                if (confirmed) void act(() => client.deactivateLicense());
              }}>Deactivate</button>
          </div>
          <dl style={{ marginTop: 20 }}>
            <dt>Last check-in</dt><dd>{license?.last_checkin_at ? new Date(license.last_checkin_at).toLocaleString() : 'Never'}</dd>
            <dt>Next check-in</dt><dd>{license?.next_checkin_at ? new Date(license.next_checkin_at).toLocaleString() : '—'}</dd>
          </dl>
        </section>
        <section className="card flex-1"><h2 className="card-title">License events</h2>
          {!license?.events.length ? <p className="card-subtitle">No license events yet.</p> : <div className="table-wrapper"><table>
            <thead><tr><th>Time</th><th>Event</th><th>Result</th><th>Details</th></tr></thead>
            <tbody>{license.events.map((event, index) => <tr key={`${event.occurred_at}-${index}`}>
              <td>{new Date(event.occurred_at).toLocaleString()}</td><td>{event.kind}</td><td>{event.result_code ?? '—'}</td><td>{event.message}</td>
            </tr>)}</tbody>
          </table></div>}
        </section>
      </div>
      <div className="alert alert-info" style={{ marginTop: 16 }}>
        MFA, backups, and local administrator access are included in every edition. Shared mailboxes and aliases do not count toward the user mailbox limit.
      </div>
    </>}
  </div>;
};

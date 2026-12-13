import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { IdentityStatus, MfaUserStatus } from '../types';

export const IdentityScreen: React.FC = () => {
  const [status, setStatus] = useState<IdentityStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<MfaUserStatus[]>([]);
  const [resetTarget, setResetTarget] = useState<MfaUserStatus | null>(null);

  useEffect(() => {
    Promise.all([apiClient.getIdentityStatus(), apiClient.getMfaUsers()])
      .then(([identity, mfaUsers]) => { setStatus(identity.data); setUsers(mfaUsers.data); })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load identity status.'));
  }, []);

  const resetMfa = async () => {
    if (!resetTarget) return;
    try { await apiClient.resetUserMfa(resetTarget.user_id); setUsers((current) => current.map((user) => user.user_id === resetTarget.user_id ? { ...user, enabled: false, enabled_at: null } : user)); setResetTarget(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to reset MFA.'); }
  };

  const metrics = [
    ['Local Accounts', status?.local_accounts],
    ['MFA Enforced Domains', status?.mfa_enforced_domains],
    ['Users with MFA', status?.users_with_mfa],
    ['Application Passwords', status?.app_passwords],
  ] as const;

  return (
    <div className="screen-container identity-screen" data-testid="identity-screen">
      <div className="screen-header">
        <div className="header-titles">
          <h1 className="screen-title">Identity</h1>
          <p className="screen-desc">Local accounts and authentication policy for this tenant.</p>
        </div>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="metrics-grid">
        {metrics.map(([label, value]) => {
          const displayValue = label === 'Users with MFA' && value === null
            ? 'Not tracked'
            : typeof value === 'number' ? value.toLocaleString() : '—';
          return (
            <div className="card metric-card" key={label}>
              <span className="metric-label">{label}</span>
              <span className="metric-value" style={{ fontSize: '22px' }}>{displayValue}</span>
            </div>
          );
        })}
      </div>
      <div className="dashboard-row">
        <div className="card flex-1">
          <h2 className="card-title">Local Authentication</h2>
          <p className="card-subtitle">Tenant account and MFA status</p>
          <div className="status-list" style={{ marginTop: '16px' }}>
            <div className="status-item">
              <span className="status-item-label">MFA enforcement</span>
              <span className="cell-emphasis">{status ? `${status.mfa_enforced_domains} domains` : 'Unknown'}</span>
            </div>
            <div className="status-item">
              <span className="status-item-label">External identity providers (SSO/SCIM)</span>
              <span className="cell-dim">not available in this version</span>
            </div>
          </div>
        </div>
        <div className="card flex-1">
          <h2 className="card-title">Application Passwords</h2>
          <p className="card-subtitle">Active tenant application passwords</p>
          <div className="status-list" style={{ marginTop: '16px' }}>
            <div className="status-item">
              <span className="status-item-label">Count</span>
              <span className="cell-emphasis cell-mono">{status ? status.app_passwords.toLocaleString() : 'Unknown'}</span>
            </div>
          </div>
        </div>
      </div>
      <div className="card" style={{ marginTop: 20 }}>
        <h2 className="card-title">User MFA</h2>
        <div className="table-container"><table><thead><tr><th>User</th><th>Status</th><th>Enabled</th><th>Action</th></tr></thead><tbody>
          {users.map((user) => <tr key={user.user_id}><td>{user.email}</td><td>{user.enabled ? 'Enabled' : 'Not enrolled'}</td><td>{user.enabled_at ? new Date(user.enabled_at).toLocaleDateString() : '—'}</td><td>{user.enabled && <button className="btn btn-secondary" onClick={() => setResetTarget(user)}>Reset MFA</button>}</td></tr>)}
        </tbody></table></div>
      </div>
      {resetTarget && <div className="modal-backdrop" role="presentation"><div className="modal" role="dialog" aria-modal="true" aria-labelledby="mfa-reset-title"><h2 id="mfa-reset-title">Reset MFA?</h2><p>Remove MFA for {resetTarget.email}. They will need to enroll again if their domain requires it.</p><button className="btn btn-secondary" onClick={() => setResetTarget(null)}>Cancel</button><button className="btn btn-primary" onClick={() => void resetMfa()}>Reset MFA</button></div></div>}
    </div>
  );
};

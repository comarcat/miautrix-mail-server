import React, { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { IdentityStatus } from '../types';

export const IdentityScreen: React.FC = () => {
  const [status, setStatus] = useState<IdentityStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient.getIdentityStatus()
      .then((response) => setStatus(response.data))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load identity status.'));
  }, []);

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
    </div>
  );
};

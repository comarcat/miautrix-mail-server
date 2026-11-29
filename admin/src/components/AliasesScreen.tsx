import React, { useEffect, useMemo, useState } from 'react';
import { apiClient as defaultClient } from '../api/client';
import type { AdminApiClient } from '../api/client';
import type { AdminUserItem, AliasItem, DomainItem, SharedMailbox } from '../types';
import { ALL_DOMAINS } from '../utils/domainFilter';
import { useConfirmDialog } from './common/useConfirmDialog';

interface AliasesScreenProps {
  client?: AdminApiClient;
  domainFilter?: string;
}

export const AliasesScreen: React.FC<AliasesScreenProps> = ({ client = defaultClient, domainFilter = ALL_DOMAINS }) => {
  const [aliases, setAliases] = useState<AliasItem[]>([]);
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [mailboxes, setMailboxes] = useState<Array<{ id: string; address: string; kind: string }>>([]);
  const [address, setAddress] = useState('');
  const [mailboxId, setMailboxId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { ask, dialog } = useConfirmDialog();

  const selectedDomainId = useMemo(
    () => domains.find((domain) => domain.name.toLowerCase() === domainFilter.toLowerCase())?.id,
    [domains, domainFilter],
  );

  const load = async () => {
    setError('');
    try {
      const [domainResponse, aliasResponse, userResponse, sharedResponse] = await Promise.all([
        client.getDomains(),
        client.getAliases(selectedDomainId),
        client.getUsers(),
        client.getSharedMailboxes(),
      ]);
      setDomains(domainResponse.data);
      setAliases(aliasResponse.data);
      const users = userResponse.data
        .filter((user: AdminUserItem) => user.mailbox_id)
        .map((user: AdminUserItem) => ({ id: user.mailbox_id!, address: user.email, kind: 'user' }));
      const shared = sharedResponse.data.map((mailbox: SharedMailbox) => ({ id: mailbox.id, address: mailbox.email, kind: 'shared' }));
      setMailboxes([...users, ...shared]);
      setMailboxId((current) => current || users[0]?.id || shared[0]?.id || '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load aliases.');
    }
  };

  useEffect(() => { void load(); }, [selectedDomainId]);

  const createAlias = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await client.createAlias({ address, mailbox_id: mailboxId, is_enabled: true });
      setAddress('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create alias.');
    } finally {
      setBusy(false);
    }
  };

  const toggleAlias = async (alias: AliasItem) => {
    try {
      await client.updateAlias(alias.id, { mailbox_id: alias.mailbox_id, is_enabled: !alias.is_enabled });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update alias.');
    }
  };

  const removeAlias = async (alias: AliasItem) => {
    if (!await ask({ title: 'Delete alias', message: `Delete ${alias.address}?`, tone: 'danger' })) return;
    try {
      await client.deleteAlias(alias.id);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete alias.');
    }
  };

  const visibleAliases = aliases.filter((alias) => !selectedDomainId || alias.domain_id === selectedDomainId);

  return (
    <section className="screen-container">
      {dialog}
      <header className="screen-header">
        <div>
          <h1>Aliases</h1>
          <p>Manage external addresses that deliver to a mailbox.</p>
        </div>
      </header>
      {error && <div role="alert" className="alert alert-error">{error}</div>}
      <form className="card" onSubmit={createAlias}>
        <h2 className="card-title">Create alias</h2>
        <label className="form-label">
          Address
          <input
            className="input-text"
            required
            type="email"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="sales@example.com"
          />
        </label>
        <label className="form-label">
          Target mailbox
          <select className="input-select" required value={mailboxId} onChange={(event) => setMailboxId(event.target.value)}>
            <option value="">Choose a mailbox</option>
            {mailboxes.map((mailbox) => <option key={mailbox.id} value={mailbox.id}>{mailbox.address} ({mailbox.kind})</option>)}
          </select>
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy || !mailboxId}>{busy ? 'Creating…' : 'Create alias'}</button>
      </form>
      <div className="card">
        <h2 className="card-title">{domainFilter === ALL_DOMAINS ? 'All aliases' : `Aliases for ${domainFilter}`}</h2>
        {visibleAliases.length === 0 ? <p>No aliases found.</p> : (
          <table className="data-table">
            <thead><tr><th>Address</th><th>Target mailbox</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {visibleAliases.map((alias) => (
                <tr key={alias.id}>
                  <td>{alias.address}</td>
                  <td>{alias.mailbox_address}</td>
                  <td>{alias.is_enabled ? 'Enabled' : 'Disabled'}</td>
                  <td>
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={() => void toggleAlias(alias)}
                    >{alias.is_enabled ? 'Disable' : 'Enable'}</button>
                    <button className="btn btn-danger" type="button" onClick={() => void removeAlias(alias)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};

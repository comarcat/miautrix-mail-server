import React, { useEffect, useState } from 'react';
import { apiClient as defaultClient } from '../api/client';
import type { AdminApiClient } from '../api/client';
import type { AliasItem } from '../types';

export const MailboxAliasesSection: React.FC<{ mailboxId?: string | null; client?: AdminApiClient }> = ({ mailboxId, client = defaultClient }) => {
  const [aliases, setAliases] = useState<AliasItem[]>([]);
  useEffect(() => {
    if (!mailboxId) return;
    let active = true;
    void client.getAliases(undefined, mailboxId).then((response) => {
      if (active) setAliases(response.data);
    }).catch(() => {
      if (active) setAliases([]);
    });
    return () => { active = false; };
  }, [client, mailboxId]);

  if (!mailboxId) return null;
  return (
    <section className="card mailbox-aliases-section">
      <h3>Aliases</h3>
      {aliases.length === 0 ? <p className="cell-dim">No aliases assigned.</p> : (
        <ul>{aliases.map((alias) => <li key={alias.id}>{alias.address} <span className="cell-dim">{alias.is_enabled ? 'Enabled' : 'Disabled'}</span></li>)}</ul>
      )}
    </section>
  );
};

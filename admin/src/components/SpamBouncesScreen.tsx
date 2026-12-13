import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { MailReviewBounce, MailReviewHeldDetail, MailReviewHeldItem,
  MailReviewRejection } from '../types';
import { ConfirmDialog } from './common/ConfirmDialog';

type Tab = 'held' | 'bounces' | 'rejections';
type PendingAction = { kind: 'release' | 'delete' | 'retry' | 'bounce-delete' |
  'bulk-delete' | 'bulk-release';
  id?: string } | null;

interface SpamBouncesScreenProps { onBack: () => void; onOpenRule: (rule: import('../types').MailFlowRuleItem) => void }

export const SpamBouncesScreen: React.FC<SpamBouncesScreenProps> = ({ onBack, onOpenRule }) => {
  const [acknowledged, setAcknowledged] = useState(
    () => sessionStorage.getItem('mail-review-warning-ack') === 'yes',
  );
  const [ackLoading, setAckLoading] = useState(false);
  const [tab, setTab] = useState<Tab>('held');
  const [held, setHeld] = useState<MailReviewHeldItem[]>([]);
  const [bounces, setBounces] = useState<MailReviewBounce[]>([]);
  const [rejections, setRejections] = useState<MailReviewRejection[]>([]);
  const [detail, setDetail] = useState<MailReviewHeldDetail | null>(null);
  const [detailTitle, setDetailTitle] = useState('Message preview');
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState('');
  const [senderDomain, setSenderDomain] = useState('');
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState<PendingAction>(null);
  const [blockRejection, setBlockRejection] = useState<MailReviewRejection | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRows = useCallback(async () => {
    if (!acknowledged) return;
    setLoading(true);
    setError(null);
    try {
      const dates = { from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
        to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
        page: 1, pageSize: 50 };
      if (tab === 'held') {
        const response = await apiClient.getMailReviewHeld({ ...dates, q: query || undefined,
          page, status: 'Quarantined' });
        setHeld(response.data ?? []);
      } else if (tab === 'bounces') {
        const response = await apiClient.getMailReviewBounces({ ...dates, q: query || undefined, page });
        setBounces(response.data ?? []);
      } else {
        const response = await apiClient.getMailReviewRejections({ ...dates,
          reason: reason || undefined, sender_domain: senderDomain || undefined, page });
        setRejections(response.data ?? []);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Mail review could not be loaded.');
    } finally { setLoading(false); }
  }, [acknowledged, from, page, query, reason, senderDomain, tab, to]);

  useEffect(() => { void loadRows(); }, [loadRows]);

  const acknowledge = async () => {
    setAckLoading(true);
    try {
      await apiClient.acknowledgeMailReview();
      sessionStorage.setItem('mail-review-warning-ack', 'yes');
      setAcknowledged(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Acknowledgement failed.');
    } finally { setAckLoading(false); }
  };

  const runAction = async () => {
    if (!pending) return;
    try {
      if (pending.kind === 'release' && pending.id) await apiClient.releaseMailReviewHeld(pending.id);
      if (pending.kind === 'delete' && pending.id) await apiClient.deleteMailReviewHeld(pending.id);
      if (pending.kind === 'retry' && pending.id) await apiClient.retryMailReviewBounce(pending.id);
      if (pending.kind === 'bounce-delete' && pending.id) await apiClient.deleteMailReviewBounce(pending.id);
      if (pending.kind === 'bulk-release') await apiClient.releaseMailReviewMany(selected);
      if (pending.kind === 'bulk-delete') await apiClient.deleteMailReviewMany(selected, 'DELETE');
      setSelected([]);
      setPending(null);
      await loadRows();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Action failed.');
      setPending(null);
    }
  };

  const blockSenderDomain = async () => {
    if (!blockRejection) return;
    try {
      const response = await apiClient.blockRejectedSenderDomain(blockRejection.id);
      setBlockRejection(null);
      onOpenRule(response.data.rule);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sender domain could not be blocked.');
      setBlockRejection(null);
    }
  };

  const exportCsv = async () => {
    try {
      const blob = await apiClient.exportMailReviewRejections({
        from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
        to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
        reason: reason || undefined, sender_domain: senderDomain || undefined,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'mail-rejections.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'CSV export failed.');
    }
  };

  const toggleSelected = (id: string) => setSelected(current => current.includes(id)
    ? current.filter(item => item !== id) : [...current, id]);

  const preview = async (item: MailReviewHeldItem) => {
    try {
      const response = await apiClient.getMailReviewHeldDetail(item.id);
      setDetailTitle(item.subject || 'Message preview');
      setDetail(response.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Preview failed.');
    }
  };

  const actionMessage = pending?.kind === 'release' ? 'Release this message to the original recipient Inbox?'
    : pending?.kind === 'delete' ? 'Permanently delete this held message?'
      : pending?.kind === 'retry' ? 'Retry delivery of this hard bounce?'
        : pending?.kind === 'bounce-delete' ? 'Permanently delete this hard bounce?'
        : pending?.kind === 'bulk-release' ? `Release ${selected.length} selected messages?`
          : `Permanently delete ${selected.length} selected messages?`;

  return <div className="screen-container" data-testid="spam-bounces-screen">
    <div className="screen-header">
      <div className="header-titles"><h1 className="screen-title">Spam &amp; Bounces</h1>
        <p className="screen-desc">Review held messages, hard bounces and SMTP rejections.</p></div>
      <div className="header-actions"><button className="btn btn-secondary" onClick={() => void loadRows()}>Refresh</button></div>
    </div>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <div className="card filter-bar">
      <label className="tenant-picker"><span className="tenant-picker-label">From</span>
        <input className="input-select input-select-sm" type="date" value={from} onChange={event => { setPage(1); setFrom(event.target.value); }} /></label>
      <label className="tenant-picker"><span className="tenant-picker-label">To</span>
        <input className="input-select input-select-sm" type="date" value={to} onChange={event => { setPage(1); setTo(event.target.value); }} /></label>
      {tab === 'rejections' ? <>
        <label className="tenant-picker"><span className="tenant-picker-label">Reason</span>
          <select className="input-select input-select-sm" value={reason} onChange={event => { setPage(1); setReason(event.target.value); }}>
            <option value="">All reasons</option>
            {['unknown_recipient', 'rule', 'antispam', 'antimalware', 'block_rule', 'other']
              .map(value => <option key={value}>{value}</option>)}
          </select></label>
        <input className="input-search" aria-label="Sender domain" placeholder="Sender domain"
          value={senderDomain} onChange={event => {
            setPage(1);
            setSenderDomain(event.target.value);
          }} />
      </> : <input className="input-search" aria-label="Search mail review"
        placeholder="Search sender, recipient, subject" value={query}
        onChange={event => { setPage(1); setQuery(event.target.value); }} />}
      {tab === 'rejections' && <button className="btn btn-secondary" onClick={() => void exportCsv()}>Export CSV</button>}
    </div>
    <div className="chip-group" role="tablist" aria-label="Mail review sections">
      {([['held', 'Spam & quarantine'], ['bounces', 'Hard bounces'], ['rejections', 'Rejected']] as const).map(([value, label]) =>
        <button key={value} role="tab" aria-selected={tab === value} className={`chip ${tab === value ? 'chip-active' : ''}`}
          data-testid={`mail-review-tab-${value}`} onClick={() => { setPage(1); setTab(value); }}>{label}</button>)}
    </div>
    {tab === 'held' && selected.length > 0 && <div className="header-actions">
      <button className="btn btn-secondary" onClick={() => setPending({ kind: 'bulk-release' })}>Release selected</button>
      <button className="btn btn-danger" onClick={() => setPending({ kind: 'bulk-delete' })}>Delete selected</button>
    </div>}
    <div className="card table-card">
      {loading || !acknowledged ? <div className="loading-state"><div className="spinner" /><p>Loading...</p></div> :
        <div className="table-responsive"><table className="data-table">
          {tab === 'held' && <>
            <thead><tr><th>Select</th><th>Status</th><th>Score</th>
              <th>Subject / Recipient</th><th>Sender</th><th>Reason</th>
              <th>Received</th><th>Actions</th></tr></thead>
            <tbody>{held.map(item => <tr key={item.id}>
              <td><input type="checkbox" aria-label={`Select ${item.id}`}
                checked={selected.includes(item.id)} onChange={() => toggleSelected(item.id)} /></td>
              <td>{item.status}</td><td>{item.score}</td>
              <td><button className="btn btn-link" onClick={() => void preview(item)}>
                {item.subject || '(no subject)'}</button>
                <div className="cell-dim">{item.recipient}</div></td>
              <td>{item.sender}</td><td>{item.reason}</td>
              <td>{new Date(item.quarantined_at).toLocaleString()}</td><td>
                <button className="btn btn-secondary"
                  onClick={() => setPending({ kind: 'release', id: item.id })}>Release</button>{' '}
                <button className="btn btn-danger"
                  onClick={() => setPending({ kind: 'delete', id: item.id })}>Delete</button>
              </td></tr>)}</tbody>
          </>}
          {tab === 'bounces' && <>
            <thead><tr><th>Recipient</th><th>Sender</th><th>Subject</th>
              <th>Attempts</th><th>Last response</th><th>Last attempt</th>
              <th>Actions</th></tr></thead><tbody>
            {bounces.map(item => <tr key={item.id}><td>{item.recipient}</td>
              <td>{item.sender}</td><td>{item.subject}</td><td>{item.attempts}</td>
              <td>{item.last_error}</td><td>{item.last_attempt_at &&
                new Date(item.last_attempt_at).toLocaleString()}</td><td>
              <button className="btn btn-secondary" onClick={() => setPending({ kind: 'retry', id: item.id })}>Retry</button>{' '}
              <button className="btn btn-danger" onClick={() => setPending({ kind: 'bounce-delete', id: item.id })}>Delete</button></td></tr>)}
          </tbody></>}
          {tab === 'rejections' && <>
            <thead><tr><th>Time</th><th>Stage</th><th>Reason</th><th>Reply</th>
              <th>Remote IP</th><th>MAIL FROM</th><th>RCPT TO</th><th>Rule</th><th>Actions</th></tr></thead>
            <tbody>{rejections.map(item => <tr key={item.id}>
              <td>{new Date(item.occurred_at).toLocaleString()}</td>
              <td>{item.stage}</td><td>{item.reason}</td><td>{item.reply_code}</td>
              <td>{item.remote_ip}</td><td>{item.mail_from}</td>
              <td>{item.rcpt_to}</td><td>{item.rule_name}</td><td>
                <button className="btn btn-secondary" disabled={!item.mail_from || !item.mail_from.includes('@')}
                  onClick={() => setBlockRejection(item)}>Block sender domain</button></td></tr>)}
          </tbody></>}
        </table></div>}
    </div>
    <div className="table-pagination" aria-label="Mail review pagination">
      <button className="btn btn-secondary" disabled={page <= 1}
        onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button>
      <span className="cell-dim">Page {page}</span>
      <button className="btn btn-secondary" disabled={loading ||
        (tab === 'held' ? held.length : tab === 'bounces' ? bounces.length : rejections.length) < 50}
        onClick={() => setPage(value => value + 1)}>Next</button>
    </div>
    {!acknowledged && <ConfirmDialog open title="Mail review warning"
      message="These messages may be dangerous (malware, phishing). Opening, releasing or deleting them is recorded."
      confirmLabel={ackLoading ? 'Continuing…' : 'Continue'} cancelLabel="Cancel"
      onConfirm={acknowledge} onCancel={onBack} />}
    <ConfirmDialog open={Boolean(pending)} title="Confirm mail review action"
      message={actionMessage} tone="danger" confirmLabel="Confirm"
      requireText={pending?.kind === 'bulk-delete' ? 'DELETE' : undefined}
      onConfirm={runAction} onCancel={() => setPending(null)} />
    <ConfirmDialog open={Boolean(blockRejection)} title="Create rule draft"
      message={blockRejection ? <>Create a disabled rule to reject mail from <strong>{blockRejection.mail_from?.split('@').pop()?.replace(/[<>]/g, '')}</strong>? You can review and enable it in the Rule Designer.</> : ''}
      confirmLabel="Create draft" onConfirm={blockSenderDomain} onCancel={() => setBlockRejection(null)} />
    {detail && <div className="modal-backdrop" data-testid="mail-review-preview">
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="preview-title">
        <div className="modal-header"><h2 className="modal-title" id="preview-title">{detailTitle}</h2>
          <button className="btn btn-secondary" onClick={() => setDetail(null)}>Close</button></div>
        <div className="modal-body"><h3>Headers</h3><dl>{Object.entries(detail.headers).map(([name, value]) =>
          <div className="detail-row" key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
          <h3>Safe text preview</h3><pre>{detail.preview}</pre><h3>Attachments</h3>
          <ul>{detail.attachments.map((file, index) => <li key={`${file.name}-${index}`}>{file.name} · {file.size} bytes · {file.type}</li>)}</ul>
        </div>
      </div></div>}
  </div>;
};

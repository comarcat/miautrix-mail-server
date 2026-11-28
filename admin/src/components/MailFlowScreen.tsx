import React, { useCallback, useEffect, useState } from 'react';
import { MailFlowRuleItem, RuleWrite } from '../types';
import { AdminApiClient, apiClient as defaultClient } from '../api/client';
import { ALL_DOMAINS } from '../utils/domainFilter';

interface MailFlowScreenProps { client?: AdminApiClient; onOpenDesigner?: (rule?: MailFlowRuleItem) => void; domainFilter?: string; }
export const MailFlowScreen: React.FC<MailFlowScreenProps> = ({ client = defaultClient, onOpenDesigner, domainFilter }) => {
  const [rules, setRules] = useState<MailFlowRuleItem[]>([]);
  const [domains, setDomains] = useState<Record<string,string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await client.getRules(); setRules(res.data ?? []);
      const domainRes = await client.getDomains().catch(() => null);
      if (domainRes) setDomains(Object.fromEntries(domainRes.data.map(d=>[d.id,d.name])));
    }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load rules'); }
  }, [client]);
  useEffect(() => { void load(); }, [load]);
  const visibleRules = rules.filter((rule) => domainFilter === undefined || domainFilter === ALL_DOMAINS || rule.scope.type === 'tenant' || domains[rule.scope.domain_id]?.toLowerCase() === domainFilter.toLowerCase());
  const writeOf = (rule: MailFlowRuleItem): RuleWrite => ({ name: rule.name, description: rule.description, schema_version: 1, direction: 'inbound', scope: rule.scope, match_mode: rule.match_mode, priority: rule.priority, is_enabled: false, stop_after_match: rule.stop_after_match, conditions: rule.conditions, actions: rule.actions });
  const run = async (action: () => Promise<unknown>) => { setBusy(true); setError(null); try { await action(); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Rule update failed'); } finally { setBusy(false); } };
  const toggle = async (rule: MailFlowRuleItem) => {
    if (!rule.is_enabled) {
      const broadReject = rule.actions.some(a=>a.type==='reject') && (!rule.conditions.some(c=>['sender_address','sender_domain','recipient_address','recipient_domain'].includes(c.field)) || rule.conditions.some(c=>c.field==='recipient_is_internal'&&c.value===false));
      if (broadReject && !window.confirm('This reject rule is broad and may match all external mail. Continue?')) return;
      await run(async () => { const dry = await client.dryRunRule(writeOf(rule)); if (!window.confirm(`This rule would have matched ${dry.data.matched} of the last ${dry.data.evaluated} messages. Enable it?`)) return; await client.setRuleEnabled(rule.id, true); });
      return;
    }
    await run(() => client.setRuleEnabled(rule.id, false));
  };
  const reorderVisible = (ordered: MailFlowRuleItem[]) => { const visibleIds=new Set(visibleRules.map(r=>r.id));let nextIndex=0;const fullOrder=rules.map(r=>visibleIds.has(r.id)?ordered[nextIndex++]:r);void run(async()=>{const res=await client.reorderRules(fullOrder.map(r=>r.id));setRules(res.data);}); };
  const move = (index: number, delta: number) => { const ordered = [...visibleRules]; const target = index + delta; if (target < 0 || target >= ordered.length) return; [ordered[index], ordered[target]] = [ordered[target], ordered[index]]; reorderVisible(ordered); };
  const dropOn = (targetIndex:number) => { if(!draggedId)return;const from=visibleRules.findIndex(r=>r.id===draggedId);if(from<0||from===targetIndex)return;const ordered=[...visibleRules];const [dragged]=ordered.splice(from,1);ordered.splice(targetIndex,0,dragged);reorderVisible(ordered);setDraggedId(null); };
  return <div className="screen-container mailflow-screen" data-testid="mailflow-screen">
    <div className="screen-header"><div className="header-titles"><h1 className="screen-title">Mail Flow Rules</h1><p className="screen-desc">Inbound rules run in ascending priority.</p></div><button className="btn btn-primary" onClick={() => onOpenDesigner?.()}>Create rule</button></div>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <div className="card table-card"><table className="data-table"><thead><tr><th>Priority</th><th>Name</th><th>Scope</th><th>Status</th><th>Conditions</th><th>Actions</th><th>Last fired</th><th>Fires</th><th>Manage</th></tr></thead>
      <tbody>{visibleRules.map((rule, index) => <tr key={rule.id} data-testid={`rule-row-${rule.id}`} draggable onDragStart={()=>setDraggedId(rule.id)} onDragOver={e=>e.preventDefault()} onDrop={()=>dropOn(index)}>
        <td><button aria-label={`Move ${rule.name} up`} disabled={busy || index === 0} onClick={() => move(index, -1)}>↑</button> <button aria-label={`Move ${rule.name} down`} disabled={busy || index === visibleRules.length - 1} onClick={() => move(index, 1)}>↓</button> {rule.priority}</td>
        <td><button className="btn btn-ghost" onClick={() => onOpenDesigner?.(rule)}>{rule.name}</button>{rule.pending_review && <span className="badge badge-warning">Review before enabling</span>}</td>
        <td><span className="badge badge-info">{rule.scope.type === 'tenant' ? 'Tenant' : `Domain ${domains[rule.scope.domain_id] ?? rule.scope.domain_id}`}</span></td>
        <td><label><input aria-label={`Enable ${rule.name}`} type="checkbox" checked={rule.is_enabled} disabled={busy} onChange={() => void toggle(rule)}/>{rule.is_enabled ? 'Enabled' : 'Disabled'}</label></td>
        <td>{rule.conditions.map(c => `${c.field} ${c.operator} ${Array.isArray(c.value) ? c.value.join(', ') : c.value}`).join('; ')}</td><td>{rule.actions.map(a => a.type).join(', ')}</td>
        <td>{rule.last_fired_at ? new Date(rule.last_fired_at).toLocaleString() : 'Never'}</td><td>{rule.fire_count}</td>
        <td><button disabled={busy} onClick={() => void run(() => client.createRule({ ...writeOf(rule), name: `${rule.name} copy`, priority: rule.priority + 1 }))}>Duplicate</button> <button disabled={busy} onClick={() => { if (window.confirm(`Delete “${rule.name}”?`)) void run(() => client.deleteRule(rule.id)); }}>Delete</button></td>
      </tr>)}</tbody></table>{visibleRules.length === 0 && <p className="empty-state">No mail flow rules for this domain.</p>}</div>
  </div>;
};

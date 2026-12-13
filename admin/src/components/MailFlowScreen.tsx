import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient, apiClient as defaultClient } from '../api/client';
import { MailFlowRuleItem, RuleWrite } from '../types';
import { ALL_DOMAINS } from '../utils/domainFilter';
import { isBroadReject } from './rules/ruleSchema';
import { RulesListRow } from './rules/RulesListRow';
import { useConfirmDialog } from './common/useConfirmDialog';

interface MailFlowScreenProps {
  client?: AdminApiClient;
  onOpenDesigner?: (rule?: MailFlowRuleItem) => void;
  domainFilter?: string;
}

export const MailFlowScreen: React.FC<MailFlowScreenProps> = ({
  client = defaultClient,
  onOpenDesigner,
  domainFilter,
}) => {
  const [rules, setRules] = useState<MailFlowRuleItem[]>([]);
  const [domains, setDomains] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [directionFilter, setDirectionFilter] = useState<'inbound' | 'outbound'>('inbound');
  const { ask, dialog } = useConfirmDialog();

  const loadRules = useCallback(async () => {
    try {
      const response = await client.getRules();
      setRules(response.data ?? []);
      const domainResponse = await client.getDomains().catch(() => null);
      if (domainResponse)
        setDomains(
          Object.fromEntries(
            domainResponse.data.map((domain) => [domain.id, domain.name]),
          ),
        );
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Failed to load rules',
      );
    }
  }, [client]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const visibleRules = rules.filter((rule) => rule.direction === directionFilter).filter(
    (rule) =>
      domainFilter === undefined ||
      domainFilter === ALL_DOMAINS ||
      rule.scope.type === 'tenant' ||
      domains[rule.scope.domain_id]?.toLowerCase() ===
        domainFilter.toLowerCase(),
  );

  const toWrite = (rule: MailFlowRuleItem): RuleWrite => ({
    name: rule.name,
    description: rule.description,
    schema_version: 1,
    direction: rule.direction,
    scope: rule.scope,
    match_mode: rule.match_mode,
    priority: rule.priority,
    is_enabled: false,
    stop_after_match: rule.stop_after_match,
    conditions: rule.conditions,
    actions: rule.actions,
  });

  const runUpdate = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await loadRules();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : 'Rule update failed',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (rule: MailFlowRuleItem) => {
    if (rule.is_enabled) {
      await runUpdate(() => client.setRuleEnabled(rule.id, false));
      return;
    }
    if (isBroadReject(toWrite(rule))) {
      const confirmed = await ask({
        title: 'Broad reject rule',
        message: 'This reject rule is broad and may match all external mail. Continue?',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    await runUpdate(async () => {
      const dryRun = await client.dryRunRule(toWrite(rule));
      const prompt = [
        `This rule would have matched ${dryRun.data.matched} of the last`,
        `${dryRun.data.evaluated} messages. Enable it?`,
      ].join(' ');
      if (await ask({ title: 'Enable rule', message: prompt })) await client.setRuleEnabled(rule.id, true);
    });
  };

  const handleReorder = async (orderedVisibleRules: MailFlowRuleItem[]) => {
    const visibleIds = new Set(visibleRules.map((rule) => rule.id));
    let nextVisibleIndex = 0;
    const fullOrder = rules.map((rule) =>
      visibleIds.has(rule.id) ? orderedVisibleRules[nextVisibleIndex++] : rule,
    );
    await runUpdate(async () => {
      const response = await client.reorderRules(
        fullOrder.map((rule) => rule.id),
      );
      setRules(response.data);
    });
  };

  const handleMove = (index: number, delta: number) => {
    const ordered = [...visibleRules];
    const target = index + delta;
    if (target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    void handleReorder(ordered);
  };

  const handleDragStart = (ruleId: string) => setDraggedId(ruleId);
  const handleDrop = (targetIndex: number) => {
    if (!draggedId) return;
    const sourceIndex = visibleRules.findIndex((rule) => rule.id === draggedId);
    if (sourceIndex < 0 || sourceIndex === targetIndex) return;
    const ordered = [...visibleRules];
    const [draggedRule] = ordered.splice(sourceIndex, 1);
    ordered.splice(targetIndex, 0, draggedRule);
    setDraggedId(null);
    void handleReorder(ordered);
  };

  const handleEdit = (rule: MailFlowRuleItem) => onOpenDesigner?.(rule);
  const handleCreate = () => onOpenDesigner?.();
  const handleDuplicate = (rule: MailFlowRuleItem) => {
    void runUpdate(() =>
      client.createRule({
        ...toWrite(rule),
        name: `${rule.name} copy`,
        priority: rule.priority + 1,
      }),
    );
  };
  const handleDelete = async (rule: MailFlowRuleItem) => {
    if (await ask({ title: 'Delete rule', message: `Delete “${rule.name}”?`, tone: 'danger' })) {
      await runUpdate(() => client.deleteRule(rule.id));
    }
  };

  return (
    <div
      className="screen-container mailflow-screen"
      data-testid="mailflow-screen"
    >
      {dialog}
      <div className="screen-header">
        <div className="header-titles">
          <h1 className="screen-title">Mail Flow Rules</h1>
          <p className="screen-desc">
            {directionFilter === 'inbound' ? 'Inbound' : 'Outbound'} rules run in ascending priority.
          </p>
        </div>
        <label>Direction <select className="input-select" aria-label="Rule direction filter" value={directionFilter} onChange={(event) => setDirectionFilter(event.target.value as 'inbound' | 'outbound')}><option value="inbound">Inbound</option><option value="outbound">Outbound</option></select></label>
        <button className="btn btn-primary" onClick={handleCreate}>
          Create rule
        </button>
      </div>
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      <div className="card table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Priority</th>
              <th>Name</th>
              <th>Scope</th>
              <th>Status</th>
              <th>Conditions</th>
              <th>Actions</th>
              <th>Last fired</th>
              <th>Fires</th>
              <th>Manage</th>
            </tr>
          </thead>
          <tbody>
            {visibleRules.map((rule, index) => (
              <RulesListRow
                key={rule.id}
                rule={rule}
                index={index}
                count={visibleRules.length}
                domainName={
                  rule.scope.type === 'domain'
                    ? domains[rule.scope.domain_id]
                    : undefined
                }
                busy={busy}
                onMove={handleMove}
                onDragStart={handleDragStart}
                onDrop={handleDrop}
                onEdit={handleEdit}
                onToggle={handleToggle}
                onDuplicate={handleDuplicate}
                onDelete={handleDelete}
              />
            ))}
          </tbody>
        </table>
        {visibleRules.length === 0 && (
          <p className="empty-state">No mail flow rules for this domain.</p>
        )}
      </div>
    </div>
  );
};

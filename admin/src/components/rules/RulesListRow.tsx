import React from 'react';
import { MailFlowRuleItem } from '../../types';

interface RulesListRowProps {
  rule: MailFlowRuleItem;
  index: number;
  count: number;
  domainName?: string;
  busy: boolean;
  onMove: (index: number, delta: number) => void;
  onDragStart: (id: string) => void;
  onDrop: (targetIndex: number) => void;
  onEdit: (rule: MailFlowRuleItem) => void;
  onToggle: (rule: MailFlowRuleItem) => void;
  onDuplicate: (rule: MailFlowRuleItem) => void;
  onDelete: (rule: MailFlowRuleItem) => void;
}

export const RulesListRow: React.FC<RulesListRowProps> = ({
  rule,
  index,
  count,
  domainName,
  busy,
  onMove,
  onDragStart,
  onDrop,
  onEdit,
  onToggle,
  onDuplicate,
  onDelete,
}) => {
  const conditionSummary = rule.conditions.map(formatCondition).join('; ');
  const actionSummary = rule.actions.map((action) => action.type).join(', ');
  const handleDragStart = () => onDragStart(rule.id);
  const handleDragOver = (event: React.DragEvent<HTMLTableRowElement>) =>
    event.preventDefault();
  const handleDrop = () => onDrop(index);
  const handleMoveUp = () => onMove(index, -1);
  const handleMoveDown = () => onMove(index, 1);
  const handleEdit = () => onEdit(rule);
  const handleToggle = () => onToggle(rule);
  const handleDuplicate = () => onDuplicate(rule);
  const handleDelete = () => onDelete(rule);

  return (
    <tr
      data-testid={`rule-row-${rule.id}`}
      draggable
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <td>
        <button
          className="btn btn-secondary btn-sm"
          aria-label={`Move ${rule.name} up`}
          disabled={busy || index === 0}
          onClick={handleMoveUp}
        >
          ↑
        </button>
        <button
          className="btn btn-secondary btn-sm"
          aria-label={`Move ${rule.name} down`}
          disabled={busy || index === count - 1}
          onClick={handleMoveDown}
        >
          ↓
        </button>
        {rule.priority}
      </td>
      <td>
        <button className="btn btn-link" onClick={handleEdit}>
          {rule.name}
        </button>
        {rule.pending_review && (
          <span className="badge badge-warning">Review before enabling</span>
        )}
      </td>
      <td>
        <span className="badge badge-info">
          {rule.scope.type === 'tenant'
            ? 'Tenant'
            : `Domain ${domainName ?? rule.scope.domain_id}`}
        </span>
      </td>
      <td>
        <label>
          <input
            className="input-checkbox"
            type="checkbox"
            aria-label={`Enable ${rule.name}`}
            checked={rule.is_enabled}
            disabled={busy}
            onChange={handleToggle}
          />
          {rule.is_enabled ? 'Enabled' : 'Disabled'}
        </label>
      </td>
      <td>{conditionSummary}</td>
      <td>{actionSummary}</td>
      <td>
        {rule.last_fired_at
          ? new Date(rule.last_fired_at).toLocaleString()
          : 'Never'}
      </td>
      <td>{rule.fire_count}</td>
      <td>
        <button className="btn btn-secondary btn-sm" type="button" disabled={busy} onClick={handleDuplicate}>
          Duplicate
        </button>
        <button className="btn btn-danger btn-sm" type="button" disabled={busy} onClick={handleDelete}>
          Delete
        </button>
      </td>
    </tr>
  );
};

function formatCondition(
  condition: MailFlowRuleItem['conditions'][number],
): string {
  const value = Array.isArray(condition.value)
    ? condition.value.join(', ')
    : condition.value;
  return `${condition.field} ${condition.operator} ${value}`;
}

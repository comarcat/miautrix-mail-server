import React, { useEffect, useState } from 'react';
import '@xyflow/react/dist/style.css';
import { AdminApiClient, apiClient as defaultClient } from '../api/client';
import {
  MailFlowRuleItem,
  RuleAction,
  RuleCondition,
  RuleWrite,
} from '../types';
import { ALL_DOMAINS } from '../utils/domainFilter';
import {
  BroadRejectWarning,
} from './rules/BroadRejectWarning';
import { useConfirmDialog } from './common/useConfirmDialog';
import { RuleActionRow } from './rules/RuleActionRow';
import { RuleConditionRow } from './rules/RuleConditionRow';
import { RuleFlowView } from './rules/RuleFlowView';
import { RuleTestPanel } from './rules/RuleTestPanel';
import {
  actionDefaults,
  isBroadReject,
  validateRule,
} from './rules/ruleSchema';

interface RuleDesignerScreenProps {
  client?: AdminApiClient;
  rule?: MailFlowRuleItem | null;
  domainFilter?: string;
  onBack?: () => void;
}

const makeEmptyRule = (): RuleWrite => ({
  name: '',
  description: '',
  schema_version: 1,
  direction: 'inbound',
  scope: { type: 'tenant' },
  match_mode: 'all',
  priority: 100,
  is_enabled: false,
  stop_after_match: false,
  conditions: [
    { field: 'sender_domain', operator: 'equals', value: '', negate: false },
  ],
  actions: [actionDefaults('quarantine')],
});

function toWritableRule(rule: MailFlowRuleItem): RuleWrite {
  const {
    id,
    created_at,
    updated_at,
    updated_by,
    last_fired_at,
    fire_count,
    pending_review,
    ...writable
  } = rule;
  void id;
  void created_at;
  void updated_at;
  void updated_by;
  void last_fired_at;
  void fire_count;
  void pending_review;
  return writable;
}

export const RuleDesignerScreen: React.FC<RuleDesignerScreenProps> = ({
  client = defaultClient,
  rule: selectedRule,
  domainFilter,
  onBack,
}) => {
  const [rule, setRule] = useState<RuleWrite>(makeEmptyRule);
  const [ruleId, setRuleId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [domains, setDomains] = useState<Array<{ id: string; name: string }>>(
    [],
  );
  const { ask, dialog } = useConfirmDialog();

  useEffect(() => {
    if (selectedRule) {
      setRule(toWritableRule(selectedRule));
      setRuleId(selectedRule.id);
    } else {
      setRule(makeEmptyRule());
      setRuleId(null);
    }
    setErrors({});
    setMessage('');
  }, [selectedRule]);

  useEffect(() => {
    void client
      .getDomains()
      .then((response) =>
        setDomains(response.data.map(({ id, name }) => ({ id, name }))),
      )
      .catch(() => setDomains([]));
  }, [client]);

  const handleNameChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRule((current) => ({ ...current, name: event.target.value }));
  };

  const handleScopeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const domainId = event.target.value;
    setRule((current) => ({
      ...current,
      scope:
        domainId === 'tenant'
          ? { type: 'tenant' }
          : { type: 'domain', domain_id: domainId },
    }));
  };

  const handleMatchModeChange = (
    event: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    setRule((current) => ({
      ...current,
      match_mode: event.target.value as 'all' | 'any',
    }));
  };

  const handleDirectionChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const direction = event.target.value as 'inbound' | 'outbound';
    setRule((current) => ({
      ...current, direction,
      conditions: current.conditions.map((condition) => direction === 'outbound' && ['body_text','attachment_name','attachment_extension','attachment_content_type','spam_score','spf_result','dkim_result','dmarc_result','source_ip','recipient_is_internal'].includes(condition.field)
        ? { field: 'subject', operator: 'contains', value: '', negate: false } : condition),
      actions: current.actions.map((action) => direction === 'outbound' && ['quarantine','deliver_to_folder','mark_as_spam','set_spam_score','remove_header','redirect'].includes(action.type)
        ? actionDefaults('reject') : action),
    }));
  };

  const handleConditionChange = (
    index: number,
    patch: Partial<RuleCondition>,
  ) => {
    setRule((current) => ({
      ...current,
      conditions: current.conditions.map((condition, itemIndex) => {
        if (itemIndex !== index) return condition;
        if (patch.field && patch.field !== 'header') {
          const { header_name, ...withoutHeaderName } = condition;
          void header_name;
          return { ...withoutHeaderName, ...patch };
        }
        return { ...condition, ...patch };
      }),
    }));
  };

  const handleConditionRemove = (index: number) => {
    setRule((current) => ({
      ...current,
      conditions: current.conditions.filter(
        (_condition, itemIndex) => itemIndex !== index,
      ),
    }));
  };

  const handleAddCondition = () => {
    setRule((current) => ({
      ...current,
      conditions: [
        ...current.conditions,
        { field: 'subject', operator: 'contains', value: '', negate: false },
      ],
    }));
  };

  const handleActionChange = (index: number, patch: Partial<RuleAction>) => {
    setRule((current) => ({
      ...current,
      actions: current.actions.map((action, itemIndex) =>
        itemIndex === index
          ? patch.type
            ? (patch as RuleAction)
            : { ...action, ...patch }
          : action,
      ),
    }));
  };

  const handleActionRemove = (index: number) => {
    setRule((current) => ({
      ...current,
      actions: current.actions.filter(
        (_action, itemIndex) => itemIndex !== index,
      ),
    }));
  };

  const handleAddAction = () => {
    setRule((current) => ({
      ...current,
      actions: [...current.actions, actionDefaults(current.direction === 'outbound' ? 'reject' : 'quarantine')],
    }));
  };

  const handlePriorityChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRule((current) => ({
      ...current,
      priority: Number(event.target.value),
    }));
  };

  const handleStopAfterMatchChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setRule((current) => ({
      ...current,
      stop_after_match: event.target.checked,
    }));
  };

  const handleSave = async () => {
    const validationErrors = validateRule(rule);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;
    if (isBroadReject(rule)) {
      const confirmed = await ask({
        title: 'Broad reject rule',
        message: 'This reject rule is broad and may match all external mail. Continue?',
        tone: 'danger',
      });
      if (!confirmed) return;
    }

    setBusy(true);
    setMessage('');
    try {
      const response = ruleId
        ? await client.updateRule(ruleId, rule)
        : await client.createRule(rule);
      setRuleId(response.data.id);
      setRule(toWritableRule(response.data));
      setMessage('Rule saved.');
    } catch (saveError) {
      const result = readValidationErrors(saveError);
      if (result.errors) {
        setErrors(result.errors);
        setMessage('Please fix the highlighted fields.');
      } else {
        setMessage(result.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEnable = () =>
    setRule((current) => ({ ...current, is_enabled: true }));
  const handleSaveClick = () => {
    void handleSave();
  };

  const availableDomains = domains.filter(
    (domain) =>
      !domainFilter ||
      domainFilter === ALL_DOMAINS ||
      domain.name.toLowerCase() === domainFilter.toLowerCase(),
  );

  return (
    <div
      className="screen-container rule-designer-screen"
      data-testid="rule-designer-screen"
    >
      {dialog}
      <div className="screen-header">
        <h1 className="screen-title">
          {ruleId ? 'Edit' : 'Create'} {rule.direction} rule
        </h1>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={onBack}>
            Back to rules
          </button>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={handleSaveClick}
          >
            Save rule
          </button>
        </div>
      </div>
      {message && (
        <div role="status" className="alert alert-info">
          {message}
        </div>
      )}
      <BroadRejectWarning visible={isBroadReject(rule)} />
      <section className="card">
        <label>Direction <select className="input-select" aria-label="Rule direction" value={rule.direction} onChange={handleDirectionChange}><option value="inbound">Inbound</option><option value="outbound">Outbound</option></select></label>
        <label className="form-label">
          Name
          <input
            className="input-text"
            aria-label="Rule name"
            value={rule.name}
            onChange={handleNameChange}
            aria-invalid={!!errors.name}
          />
          {errors.name && <span role="alert">{errors.name}</span>}
        </label>
        <label>
          Scope
          <select
            className="input-select"
            aria-label="Rule scope"
            value={
              rule.scope.type === 'tenant' ? 'tenant' : rule.scope.domain_id
            }
            onChange={handleScopeChange}
          >
            <option value="tenant">Tenant</option>
            {availableDomains.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {domain.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          When{' '}
          <select
            className="input-select"
            aria-label="Match mode"
            value={rule.match_mode}
            onChange={handleMatchModeChange}
          >
            <option value="all">all</option>
            <option value="any">any</option>
          </select>{' '}
          of these conditions…
        </label>
        <div className="rule-condition-list">
          {rule.conditions.map((condition, index) => (
            <RuleConditionRow
              key={index}
              condition={condition}
              direction={rule.direction}
              index={index}
              domainNames={availableDomains.map((domain) => domain.name)}
              errors={errors}
              onChange={handleConditionChange}
              onRemove={handleConditionRemove}
            />
          ))}
        </div>
        <button className="btn btn-secondary" type="button" onClick={handleAddCondition}>
          Add condition
        </button>
        {errors.conditions && <span role="alert">{errors.conditions}</span>}
        <h2>…do these actions</h2>
        <div className="rule-action-list">
          {rule.actions.map((action, index) => (
            <RuleActionRow
              key={index}
              action={action}
              direction={rule.direction}
              index={index}
              errors={errors}
              onChange={handleActionChange}
              onRemove={handleActionRemove}
            />
          ))}
        </div>
        <button className="btn btn-secondary" type="button" onClick={handleAddAction}>
          Add action
        </button>
        {errors.actions && <span role="alert">{errors.actions}</span>}
        <label>
          Priority
          <input
            className="input-text"
            type="number"
            value={rule.priority}
            onChange={handlePriorityChange}
          />
        </label>
        <label>
          <input
            className="input-checkbox"
            type="checkbox"
            checked={rule.stop_after_match}
            onChange={handleStopAfterMatchChange}
          />
          Stop after match
        </label>
      </section>
      <RuleFlowView rule={rule} />
      <RuleTestPanel
        client={client}
        rule={rule}
        ruleId={ruleId}
        onEnabled={handleEnable}
      />
    </div>
  );
};

function readValidationErrors(error: unknown): {
  errors?: Record<string, string>;
  message: string;
} {
  const message =
    error instanceof Error ? error.message : 'Unable to save rule.';
  const jsonStart = message.indexOf('{');
  if (jsonStart < 0) return { message };
  try {
    const parsed = JSON.parse(message.slice(jsonStart)) as {
      errors?: Array<{ path: string; message: string }>;
    };
    if (!parsed.errors?.length) return { message };
    return {
      errors: Object.fromEntries(
        parsed.errors.map((item) => [item.path, item.message]),
      ),
      message,
    };
  } catch {
    return { message };
  }
}

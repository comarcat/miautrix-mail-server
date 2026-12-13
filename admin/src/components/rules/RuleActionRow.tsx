import React from 'react';
import { RuleAction } from '../../types';
import {
  actionDefaults,
  RULE_ACTIONS,
  RULE_ACTION_NAMES,
  RuleActionType,
} from './ruleSchema';

interface RuleActionRowProps {
  action: RuleAction;
  direction?: 'inbound' | 'outbound';
  index: number;
  errors: Record<string, string>;
  onChange: (index: number, patch: Partial<RuleAction>) => void;
  onRemove: (index: number) => void;
}

const labels: Record<string, string> = {
  smtp_code: 'SMTP code',
  enhanced_code: 'Enhanced code',
  message: 'Reject message',
  folder_name: 'Folder name',
  score: 'Spam score',
  name: 'Header name',
  value: 'Header value',
  text: 'Subject text',
  address: 'Action address',
};

export const RuleActionRow: React.FC<RuleActionRowProps> = ({
  action,
  direction = 'inbound',
  index,
  errors,
  onChange,
  onRemove,
}) => {
  const definition = RULE_ACTIONS[action.type as RuleActionType];
  const handleTypeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    onChange(index, actionDefaults(event.target.value as RuleActionType));
  };
  const handleValueChange = (key: string, value: string) => {
    const numeric = key === 'smtp_code' || key === 'score';
    onChange(index, { [key]: numeric ? Number(value) : value });
  };

  return (
    <div className="rule-action" data-testid={`action-row-${index}`}>
      <select
        className="input-select"
        aria-label={`Action ${index + 1}`}
        value={action.type}
        onChange={handleTypeChange}
      >
        {RULE_ACTION_NAMES.filter((type) => direction === 'inbound' || ['reject','add_header','prepend_subject','bcc','stop_processing'].includes(type)).map((type) => (
          <option key={type} value={type}>
            {RULE_ACTIONS[type].label}
          </option>
        ))}
      </select>
      {definition.fields.map((key) => (
        <label key={key}>
          {labels[key] ?? key}
          <input
            className="input-text"
            aria-label={labels[key] ?? key}
            type={key === 'smtp_code' || key === 'score' ? 'number' : 'text'}
            value={String(action[key] ?? '')}
            onChange={(event) => handleValueChange(key, event.target.value)}
            aria-invalid={!!errors[`actions[${index}].${key}`]}
          />
          {errors[`actions[${index}].${key}`] && (
            <span className="field-error" role="alert">{errors[`actions[${index}].${key}`]}</span>
          )}
        </label>
      ))}
      {errors[`actions[${index}]`] && (
        <span className="field-error" role="alert">{errors[`actions[${index}]`]}</span>
      )}
      <button className="btn btn-danger btn-sm" type="button" onClick={() => onRemove(index)}>
        Remove action
      </button>
    </div>
  );
};

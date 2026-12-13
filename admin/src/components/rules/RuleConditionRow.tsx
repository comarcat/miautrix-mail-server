import React from 'react';
import { RuleCondition, RuleValue } from '../../types';
import {
  AUTH_RESULTS,
  defaultValueForField,
  RULE_FIELDS,
  RULE_FIELD_NAMES,
  RuleField,
  RuleOperator,
} from './ruleSchema';

interface RuleConditionRowProps {
  condition: RuleCondition;
  direction?: 'inbound' | 'outbound';
  index: number;
  domainNames: string[];
  errors: Record<string, string>;
  onChange: (index: number, patch: Partial<RuleCondition>) => void;
  onRemove: (index: number) => void;
}

export const RuleConditionRow: React.FC<RuleConditionRowProps> = ({
  condition,
  direction = 'inbound',
  index,
  domainNames,
  errors,
  onChange,
  onRemove,
}) => {
  const path = `conditions[${index}]`;
  const definition = RULE_FIELDS[condition.field as RuleField];

  const handleFieldChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const field = event.target.value as RuleField;
    const operator = RULE_FIELDS[field].operators[0];
    onChange(index, {
      field,
      operator,
      value: defaultValueForField(field, operator),
    });
  };

  const handleOperatorChange = (
    event: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    const operator = event.target.value as RuleOperator;
    const value = operator === 'exists' ? true :
      operator === 'in_list'
        ? Array.isArray(condition.value)
          ? condition.value
          : [String(condition.value)]
        : Array.isArray(condition.value)
          ? (condition.value[0] ?? '')
          : condition.value;
    onChange(index, { operator, value });
  };

  const handleValueChange = (value: RuleValue) => onChange(index, { value });

  return (
    <div className="rule-condition" data-testid={`condition-row-${index}`}>
      <select
        className="input-select"
        aria-label={`Condition field ${index + 1}`}
        value={condition.field}
        onChange={handleFieldChange}
        aria-invalid={!!errors[`${path}.field`]}
      >
        {RULE_FIELD_NAMES.filter((field) => direction === 'inbound' || ['sender_address','sender_domain','recipient_address','recipient_domain','subject','header','size_bytes','has_attachment','recipient_count'].includes(field)).map((field) => (
          <option key={field} value={field}>
            {RULE_FIELDS[field].label}
          </option>
        ))}
      </select>
      {errors[`${path}.field`] && (
        <span className="field-error" role="alert">{errors[`${path}.field`]}</span>
      )}
      <select
        className="input-select"
        aria-label={`Condition operator ${index + 1}`}
        value={condition.operator}
        onChange={handleOperatorChange}
        aria-invalid={!!errors[`${path}.operator`]}
      >
        {definition.operators.map((operator) => (
          <option key={operator} value={operator}>
            {operator}
          </option>
        ))}
      </select>
      {errors[`${path}.operator`] && (
        <span className="field-error" role="alert">{errors[`${path}.operator`]}</span>
      )}
      {condition.field === 'header' && (
        <label>
          Header name
          <input
            className="input-text"
            aria-label="Header name"
            value={condition.header_name ?? ''}
            onChange={(event) =>
              onChange(index, { header_name: event.target.value })
            }
            aria-invalid={!!errors[`${path}.header_name`]}
          />
          {errors[`${path}.header_name`] && (
            <span className="field-error" role="alert">{errors[`${path}.header_name`]}</span>
          )}
        </label>
      )}
      <ValueEditor
        condition={condition}
        domains={domainNames}
        error={errors[`${path}.value`]}
        onChange={handleValueChange}
      />
      <label>
        <input
          className="input-checkbox"
          type="checkbox"
          checked={!!condition.negate}
          onChange={(event) =>
            onChange(index, { negate: event.target.checked })
          }
        />
        Negate
      </label>
      <button className="btn btn-danger btn-sm" type="button" onClick={() => onRemove(index)}>
        Remove
      </button>
    </div>
  );
};

interface ValueEditorProps {
  condition: RuleCondition;
  domains: string[];
  error?: string;
  onChange: (value: RuleValue) => void;
}

const ValueEditor: React.FC<ValueEditorProps> = ({
  condition,
  domains,
  error,
  onChange,
}) => {
  const definition = RULE_FIELDS[condition.field as RuleField];
  const list = condition.operator === 'in_list';
  const commonProps = {
    'aria-label': 'Condition value',
    'aria-invalid': !!error,
  };

  if (definition.valueKind === 'boolean' || condition.field === 'header' && condition.operator === 'exists') {
    return (
      <select
        className="input-select"
        {...commonProps}
        value={String(condition.value)}
        onChange={(event) => onChange(event.target.value === 'true')}
      >
        <option value="true">True</option>
        <option value="false">False</option>
      </select>
    );
  }
  if (definition.valueKind === 'auth_result' && !list) {
    return (
      <select
        className="input-select"
        {...commonProps}
        value={String(condition.value)}
        onChange={(event) => onChange(event.target.value)}
      >
        {AUTH_RESULTS.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
    );
  }

  const handleTextChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (list)
      onChange(
        event.target.value
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
      );
    else if (definition.valueKind === 'number')
      onChange(Number(event.target.value));
    else onChange(event.target.value);
  };

  return (
    <label>
      Value
      {definition.valueKind === 'domain' && (
        <datalist id="registered-domains">
          {domains.map((domain) => (
            <option key={domain} value={domain} />
          ))}
        </datalist>
      )}
      <input
        className="input-text"
        {...commonProps}
        list={
          definition.valueKind === 'domain' ? 'registered-domains' : undefined
        }
        type={definition.valueKind === 'number' ? 'number' : 'text'}
        value={
          Array.isArray(condition.value)
            ? condition.value.join(', ')
            : String(condition.value ?? '')
        }
        onChange={handleTextChange}
      />
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </label>
  );
};

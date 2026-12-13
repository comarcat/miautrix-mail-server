import { RuleAction, RuleCondition, RuleValue, RuleWrite } from '../../types';

export type RuleOperator =
  | 'equals'
  | 'contains'
  | 'starts_with'
  | 'ends_with'
  | 'matches_regex'
  | 'in_list'
  | 'greater_than'
  | 'less_than'
  | 'in_cidr'
  | 'exists';

export type RuleField =
  | 'sender_address'
  | 'sender_domain'
  | 'recipient_address'
  | 'recipient_domain'
  | 'recipient_is_internal'
  | 'subject'
  | 'header'
  | 'body_text'
  | 'size_bytes'
  | 'recipient_count'
  | 'has_attachment'
  | 'attachment_name'
  | 'attachment_extension'
  | 'attachment_content_type'
  | 'spam_score'
  | 'spf_result'
  | 'dkim_result'
  | 'dmarc_result'
  | 'source_ip';

type ValueKind =
  'text' | 'domain' | 'number' | 'boolean' | 'auth_result' | 'ip';
interface FieldDefinition {
  label: string;
  valueKind: ValueKind;
  operators: readonly RuleOperator[];
}

const textOperators = [
  'equals',
  'contains',
  'starts_with',
  'ends_with',
  'matches_regex',
  'in_list',
] as const;
const simpleTextOperators = [
  'equals',
  'contains',
  'ends_with',
  'matches_regex',
  'in_list',
] as const;
const domainOperators = ['equals', 'ends_with', 'in_list'] as const;
const authOperators = ['equals', 'in_list'] as const;

export const RULE_FIELDS: Record<RuleField, FieldDefinition> = {
  sender_address: {
    label: 'Sender address',
    valueKind: 'text',
    operators: textOperators,
  },
  sender_domain: {
    label: 'Sender domain',
    valueKind: 'domain',
    operators: domainOperators,
  },
  recipient_address: {
    label: 'Recipient address',
    valueKind: 'text',
    operators: textOperators,
  },
  recipient_domain: {
    label: 'Recipient domain',
    valueKind: 'domain',
    operators: domainOperators,
  },
  recipient_is_internal: {
    label: 'Recipient is internal',
    valueKind: 'boolean',
    operators: ['equals'],
  },
  subject: { label: 'Subject', valueKind: 'text', operators: textOperators },
  header: {
    label: 'Header value',
    valueKind: 'text',
    operators: ['exists', ...textOperators],
  },
  body_text: {
    label: 'Body text',
    valueKind: 'text',
    operators: textOperators,
  },
  size_bytes: {
    label: 'Message size (bytes)',
    valueKind: 'number',
    operators: ['greater_than', 'less_than'],
  },
  recipient_count: { label: 'Recipient count', valueKind: 'number', operators: ['greater_than', 'less_than'] },
  has_attachment: {
    label: 'Has attachment',
    valueKind: 'boolean',
    operators: ['equals'],
  },
  attachment_name: {
    label: 'Attachment name',
    valueKind: 'text',
    operators: simpleTextOperators,
  },
  attachment_extension: {
    label: 'Attachment extension',
    valueKind: 'text',
    operators: simpleTextOperators,
  },
  attachment_content_type: {
    label: 'Attachment content type',
    valueKind: 'text',
    operators: simpleTextOperators,
  },
  spam_score: {
    label: 'Spam score',
    valueKind: 'number',
    operators: ['greater_than', 'less_than'],
  },
  spf_result: {
    label: 'SPF result',
    valueKind: 'auth_result',
    operators: authOperators,
  },
  dkim_result: {
    label: 'DKIM result',
    valueKind: 'auth_result',
    operators: authOperators,
  },
  dmarc_result: {
    label: 'DMARC result',
    valueKind: 'auth_result',
    operators: authOperators,
  },
  source_ip: {
    label: 'Source IP or CIDR',
    valueKind: 'ip',
    operators: ['equals', 'in_cidr', 'in_list'],
  },
};

export const AUTH_RESULTS = [
  'pass',
  'fail',
  'softfail',
  'neutral',
  'none',
  'temperror',
  'permerror',
] as const;

export const RULE_ACTIONS = {
  reject: {
    label: 'Reject',
    fields: ['smtp_code', 'enhanced_code', 'message'],
    defaults: {
      smtp_code: 550,
      enhanced_code: '5.7.1',
      message: 'Rejected by policy',
    },
  },
  quarantine: { label: 'Quarantine', fields: [], defaults: {} },
  deliver_to_folder: {
    label: 'Deliver to folder',
    fields: ['folder_name'],
    defaults: { folder_name: '' },
  },
  mark_as_spam: { label: 'Mark as spam', fields: [], defaults: {} },
  set_spam_score: {
    label: 'Set spam score',
    fields: ['score'],
    defaults: { score: 0 },
  },
  add_header: {
    label: 'Add header',
    fields: ['name', 'value'],
    defaults: { name: '', value: '' },
  },
  remove_header: {
    label: 'Remove header',
    fields: ['name'],
    defaults: { name: '' },
  },
  prepend_subject: {
    label: 'Prepend subject',
    fields: ['text'],
    defaults: { text: '' },
  },
  redirect: {
    label: 'Redirect recipient',
    fields: ['address'],
    defaults: { address: '' },
  },
  bcc: { label: 'BCC copy', fields: ['address'], defaults: { address: '' } },
  stop_processing: { label: 'Stop processing', fields: [], defaults: {} },
} as const;

export type RuleActionType = keyof typeof RULE_ACTIONS;
export const RULE_FIELD_NAMES = Object.keys(RULE_FIELDS) as RuleField[];
export const RULE_ACTION_NAMES = Object.keys(RULE_ACTIONS) as RuleActionType[];

export function defaultValueForField(
  field: RuleField,
  operator: RuleOperator,
): RuleValue {
  if (operator === 'exists') return true;
  if (operator === 'in_list') return [];
  const valueKind = RULE_FIELDS[field].valueKind;
  if (valueKind === 'boolean') return false;
  if (valueKind === 'number') return 0;
  if (valueKind === 'auth_result') return AUTH_RESULTS[0];
  return '';
}

export function actionDefaults(type: RuleActionType): RuleAction {
  return { type, ...RULE_ACTIONS[type].defaults };
}

export function isBroadReject(
  rule: Pick<RuleWrite, 'conditions' | 'actions'>,
): boolean {
  const rejects = rule.actions.some((action) => action.type === 'reject');
  if (!rejects) return false;
  const narrowsAddress = rule.conditions.some((condition) =>
    [
      'sender_address',
      'sender_domain',
      'recipient_address',
      'recipient_domain',
    ].includes(condition.field),
  );
  const targetsAllExternal = rule.conditions.some(
    (condition) =>
      condition.field === 'recipient_is_internal' && condition.value === false,
  );
  return !narrowsAddress || targetsAllExternal;
}

export function validateRule(rule: RuleWrite): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!rule.name.trim()) errors.name = 'Name is required';
  if (rule.conditions.length === 0)
    errors.conditions = 'Add at least one condition';
  if (rule.actions.length === 0) errors.actions = 'Add at least one action';

  rule.conditions.forEach((condition, index) => {
    const path = `conditions[${index}]`;
    const definition = RULE_FIELDS[condition.field as RuleField];
    if (
      !definition ||
      !definition.operators.includes(condition.operator as RuleOperator)
    ) {
      errors[`${path}.operator`] = 'Operator is not supported for this field';
      return;
    }
    const list = condition.operator === 'in_list';
    if (list !== Array.isArray(condition.value)) {
      errors[`${path}.value`] = list
        ? 'Enter comma-separated list values'
        : 'Enter a single value';
    }
    if (condition.field === 'header' && !condition.header_name?.trim()) {
      errors[`${path}.header_name`] = 'Header name is required';
    }
    if (condition.operator === 'matches_regex') {
      try {
        new RegExp(String(condition.value));
      } catch {
        errors[`${path}.value`] = 'Enter a valid regular expression';
      }
    }
    validateConditionValue(condition, condition.field === 'header' && condition.operator === 'exists' ? 'boolean' : definition.valueKind, path, errors);
  });

  rule.actions.forEach((action, index) =>
    validateAction(action, index, errors),
  );
  if (
    rule.actions.some((action) => action.type === 'reject') &&
    rule.actions.some(
      (action) => !['reject', 'stop_processing'].includes(action.type),
    )
  ) {
    errors.actions = 'Reject cannot be combined with delivery-stage actions';
  }
  return errors;
}

function validateConditionValue(
  condition: RuleCondition,
  kind: ValueKind,
  path: string,
  errors: Record<string, string>,
) {
  const values = Array.isArray(condition.value)
    ? condition.value
    : [condition.value];
  if (
    kind === 'text' &&
    ['sender_address', 'recipient_address'].includes(condition.field) &&
    !['contains', 'starts_with', 'ends_with', 'matches_regex'].includes(
      condition.operator,
    ) &&
    values.some((value) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value)))
  ) {
    errors[`${path}.value`] = 'Enter valid email address values';
  }
  if (
    kind === 'domain' &&
    values.some(
      (value) =>
        !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(
          String(value),
        ),
    )
  ) {
    errors[`${path}.value`] = 'Enter a valid domain';
  }
  if (kind === 'number' && !Number.isFinite(Number(condition.value))) {
    errors[`${path}.value`] = 'Enter a number';
  }
  if (kind === 'number' && typeof condition.value !== 'number') {
    errors[`${path}.value`] = 'Enter a numeric value';
  }
  if (kind === 'boolean' && typeof condition.value !== 'boolean') {
    errors[`${path}.value`] = 'Choose true or false';
  }
  if (
    kind !== 'number' &&
    kind !== 'boolean' &&
    values.some((value) => typeof value !== 'string')
  ) {
    errors[`${path}.value`] = 'Enter text values';
  }
  if (
    kind === 'auth_result' &&
    values.some(
      (value) =>
        !AUTH_RESULTS.includes(String(value) as (typeof AUTH_RESULTS)[number]),
    )
  ) {
    errors[`${path}.value`] = 'Choose a valid authentication result';
  }
  if (kind === 'ip' && values.some((value) => !isIpOrCidr(String(value)))) {
    errors[`${path}.value`] = 'Enter a valid IP address or CIDR';
  }
}

function isIpOrCidr(value: string): boolean {
  const [address, mask] = value.split('/');
  if (
    mask !== undefined &&
    (!/^\d+$/.test(mask) || Number(mask) > (address.includes(':') ? 128 : 32))
  )
    return false;
  if (address.includes(':')) return /^[0-9a-f:]+$/i.test(address);
  const octets = address.split('.');
  return (
    octets.length === 4 &&
    octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255)
  );
}

function validateAction(
  action: RuleAction,
  index: number,
  errors: Record<string, string>,
) {
  const definition = RULE_ACTIONS[action.type as RuleActionType];
  if (!definition) {
    errors[`actions[${index}].type`] = 'Choose a supported action';
    return;
  }
  for (const key of definition.fields) {
    if (action[key] === undefined || String(action[key]).trim() === '')
      errors[`actions[${index}].${key}`] = `${key} is required`;
  }
  if (action.type === 'reject') {
    if (action.smtp_code !== 550 && action.smtp_code !== 554)
      errors[`actions[${index}].smtp_code`] = 'SMTP code must be 550 or 554';
    if (!/^5\.\d\.\d$/.test(String(action.enhanced_code)))
      errors[`actions[${index}].enhanced_code`] = 'Use a 5.x.x enhanced code';
    if (!/^[\x20-\x7e]{1,200}$/.test(String(action.message)))
      errors[`actions[${index}].message`] =
        'Use printable ASCII, up to 200 characters';
  }
  if (
    action.type === 'set_spam_score' &&
    (typeof action.score !== 'number' || !Number.isFinite(action.score))
  ) {
    errors[`actions[${index}].score`] = 'Enter a numeric spam score';
  }
  if (
    ['redirect', 'bcc'].includes(action.type) &&
    !/^\S+@\S+\.\S+$/.test(String(action.address))
  ) {
    errors[`actions[${index}].address`] = 'Enter a valid email address';
  }
}

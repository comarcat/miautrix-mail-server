import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { AdminApiClient } from '../api/client';
import { MailFlowRuleItem } from '../types';
import { MailFlowScreen } from './MailFlowScreen';
import { RuleDesignerScreen } from './RuleDesignerScreen';
import { RuleTestPanel } from './rules/RuleTestPanel';

vi.mock('@xyflow/react', async () => {
  const React = await import('react');
  return {
    ReactFlow: ({ children }: { children?: ReactNode }) =>
      React.createElement('div', null, children),
    Controls: () => null,
    Background: () => null,
    BackgroundVariant: { Dots: 'dots' },
  };
});

const rule: MailFlowRuleItem = {
  id: 'r1',
  name: 'Example rule',
  description: '',
  schema_version: 1,
  direction: 'inbound',
  scope: { type: 'tenant' },
  match_mode: 'all',
  priority: 1,
  is_enabled: false,
  stop_after_match: false,
  pending_review: true,
  conditions: [
    { field: 'subject', operator: 'contains', value: 'offer', negate: false },
  ],
  actions: [{ type: 'quarantine' }],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  fire_count: 4,
};
const result = {
  disposition: 'quarantine' as const,
  reject: null,
  rules: [
    {
      rule_id: 'r1',
      rule_name: 'Example rule',
      matched: true,
      skipped_reason: null,
      conditions: [
        {
          index: 0,
          field: 'subject',
          operator: 'contains',
          expected: 'offer',
          actual: 'special offer',
          result: true,
        },
        {
          index: 1,
          field: 'sender_domain',
          operator: 'equals',
          expected: 'example.net',
          actual: 'other.test',
          result: false,
        },
      ],
      actions: [{ type: 'quarantine' }],
    },
  ],
  final_actions: [{ type: 'quarantine' }],
};
describe('mail flow rule designer', () => {
  let client: AdminApiClient;
  beforeEach(() => {
    client = new AdminApiClient('http://test');
    vi.restoreAllMocks();
    vi.spyOn(client, 'getQueue').mockResolvedValue({ data: [] });
    vi.spyOn(client, 'getDomains').mockResolvedValue({ data: [] });
  });
  it('builds and saves a rule, then the saved rule appears after list reload', async () => {
    let persistedRules: MailFlowRuleItem[] = [];
    const create = vi
      .spyOn(client, 'createRule')
      .mockImplementation(async () => {
        persistedRules = [rule];
        return { data: rule };
      });
    vi.spyOn(client, 'getRules').mockImplementation(async () => ({
      data: persistedRules,
    }));
    render(<RuleDesignerScreen client={client} />);
    fireEvent.change(screen.getByLabelText('Rule name'), {
      target: { value: 'Example rule' },
    });
    fireEvent.change(screen.getByLabelText('Condition value'), {
      target: { value: 'offers.example' },
    });
    fireEvent.click(screen.getByText('Save rule'));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Example rule',
          conditions: [
            expect.objectContaining({
              field: 'sender_domain',
              value: 'offers.example',
            }),
          ],
        }),
      ),
    );
    const { unmount } = render(<MailFlowScreen client={client} />);
    await waitFor(() =>
      expect(screen.getByText('Example rule')).toBeInTheDocument(),
    );
    unmount();
  });
  it('switches direction and limits outbound condition and action choices', async () => {
    render(<RuleDesignerScreen client={client} />);
    fireEvent.change(screen.getByLabelText('Rule direction'), { target: { value: 'outbound' } });
    expect(screen.getByLabelText('Rule direction')).toHaveValue('outbound');
    const fieldOptions = Array.from((screen.getByLabelText('Condition field 1') as HTMLSelectElement).options).map(option => option.value);
    expect(fieldOptions).toContain('recipient_count');
    expect(fieldOptions).not.toContain('spf_result');
    const actionOptions = Array.from((screen.getByLabelText('Action 1') as HTMLSelectElement).options).map(option => option.value);
    expect(actionOptions).toContain('bcc');
    expect(actionOptions).not.toContain('quarantine');
  });
  it('reorders the rule list and shows pending review badge', async () => {
    const second = {
      ...rule,
      id: 'r2',
      name: 'Second rule',
      pending_review: false,
    };
    vi.spyOn(client, 'getRules').mockResolvedValue({ data: [rule, second] });
    const reorder = vi
      .spyOn(client, 'reorderRules')
      .mockResolvedValue({ data: [second, rule] });
    render(<MailFlowScreen client={client} />);
    await waitFor(() =>
      expect(screen.getByText('Review before enabling')).toBeInTheDocument(),
    );
    fireEvent.dragStart(screen.getByTestId('rule-row-r1'));
    fireEvent.dragOver(screen.getByTestId('rule-row-r2'));
    fireEvent.drop(screen.getByTestId('rule-row-r2'));
    await waitFor(() => expect(reorder).toHaveBeenCalledWith(['r2', 'r1']));
  });
  it('renders server simulation trace', async () => {
    vi.spyOn(client, 'simulateRule').mockResolvedValue({ data: result });
    render(<RuleDesignerScreen client={client} rule={rule} />);
    fireEvent.click(screen.getByText('Simulate'));
    await waitFor(() =>
      expect(screen.getByTestId('simulation-result')).toHaveTextContent(
        'actual special offer — pass',
      ),
    );
    expect(screen.getByTestId('simulation-result')).toHaveTextContent(
      'actual other.test — fail',
    );
  });
  it('warns before saving a broad reject', async () => {
    const create = vi.spyOn(client, 'createRule');
    render(<RuleDesignerScreen client={client} />);
    fireEvent.change(screen.getByLabelText('Rule name'), {
      target: { value: 'Broad reject' },
    });
    fireEvent.change(screen.getByLabelText('Condition field 1'), {
      target: { value: 'subject' },
    });
    fireEvent.change(screen.getByLabelText('Condition value'), {
      target: { value: '*' },
    });
    fireEvent.change(screen.getByLabelText('Action 1'), {
      target: { value: 'reject' },
    });
    expect(screen.getByTestId('broad-reject-warning')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByText('Save rule'));
      await Promise.resolve();
    });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(create).not.toHaveBeenCalled();
  });
  it('saves a broad reject after the warning is confirmed', async () => {
    const create = vi
      .spyOn(client, 'createRule')
      .mockResolvedValue({ data: rule });
    render(<RuleDesignerScreen client={client} />);
    fireEvent.change(screen.getByLabelText('Rule name'), {
      target: { value: 'Broad reject' },
    });
    fireEvent.change(screen.getByLabelText('Condition field 1'), {
      target: { value: 'subject' },
    });
    fireEvent.change(screen.getByLabelText('Condition value'), {
      target: { value: '*' },
    });
    fireEvent.change(screen.getByLabelText('Action 1'), {
      target: { value: 'reject' },
    });
    fireEvent.click(screen.getByText('Save rule'));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(create).toHaveBeenCalled());
  });
  it('maps server validation errors to the matching field', async () => {
    vi.spyOn(client, 'updateRule').mockRejectedValue(
      new Error(
        'API error (400): {"errors":[{"path":"conditions[0].operator","message":"Operator not allowed"}]}',
      ),
    );
    render(<RuleDesignerScreen client={client} rule={rule} />);
    fireEvent.click(screen.getByText('Save rule'));
    await waitFor(() =>
      expect(screen.getByText('Operator not allowed')).toBeInTheDocument(),
    );
  });
  it('shows the dry-run count before enabling the saved rule', async () => {
    vi.spyOn(client, 'updateRule').mockResolvedValue({
      data: { ...rule, is_enabled: false },
    });
    const enable = vi
      .spyOn(client, 'setRuleEnabled')
      .mockResolvedValue({ data: { ...rule, is_enabled: true } });
    vi.spyOn(client, 'dryRunRule').mockResolvedValue({
      data: { evaluated: 500, matched: 23 },
    });
    const onEnabled = vi.fn();
    render(
      <RuleTestPanel
        client={client}
        rule={{
          name: rule.name,
          description: rule.description,
          schema_version: 1,
          direction: 'inbound',
          scope: rule.scope,
          match_mode: rule.match_mode,
          priority: rule.priority,
          is_enabled: false,
          stop_after_match: false,
          conditions: rule.conditions,
          actions: rule.actions,
        }}
        ruleId={rule.id}
        onEnabled={onEnabled}
      />,
    );
    fireEvent.click(screen.getByText('Dry run'));
    expect(await screen.findByTestId('dry-run-count')).toHaveTextContent(
      '23 of the last 500 messages',
    );
    expect(enable).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Enable rule'));
    await waitFor(() => expect(enable).toHaveBeenCalledWith('r1', true));
    expect(onEnabled).toHaveBeenCalled();
  });
  it('filters domain-scoped rules using the selected top-bar domain', async () => {
    const otherDomain = {
      ...rule,
      id: 'r2',
      name: 'Other domain rule',
      scope: { type: 'domain' as const, domain_id: 'd2' },
    };
    const selectedDomain = {
      ...rule,
      id: 'r3',
      name: 'Selected domain rule',
      scope: { type: 'domain' as const, domain_id: 'd1' },
    };
    vi.spyOn(client, 'getRules').mockResolvedValue({
      data: [rule, selectedDomain, otherDomain],
    });
    vi.spyOn(client, 'getDomains').mockResolvedValue({
      data: [
        {
          id: 'd1',
          name: 'example.com',
          is_verified: true,
          is_primary: true,
          created_at: '2026-01-01T00:00:00Z',
          transport_mode: 'local',
        },
        {
          id: 'd2',
          name: 'other.test',
          is_verified: true,
          is_primary: false,
          created_at: '2026-01-01T00:00:00Z',
          transport_mode: 'local',
        },
      ],
    });
    render(<MailFlowScreen client={client} domainFilter="example.com" />);
    await waitFor(() =>
      expect(screen.getByTestId('rule-row-r3')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('rule-row-r1')).toBeInTheDocument();
    expect(screen.queryByTestId('rule-row-r2')).not.toBeInTheDocument();
  });
});

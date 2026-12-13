import React, { useEffect, useState } from 'react';
import { AdminApiClient } from '../../api/client';
import { RuleSimulationResult, RuleWrite } from '../../types';
import { useConfirmDialog } from '../common/useConfirmDialog';
import { isBroadReject } from './ruleSchema';

interface RuleTestPanelProps {
  client: AdminApiClient;
  rule: RuleWrite;
  ruleId: string | null;
  onEnabled: () => void;
}

interface QueueMessage {
  id: string;
  sender: string;
  recipient: string;
}
interface SampleMessage {
  sender: string;
  recipient: string;
  subject: string;
  headers: Record<string, string>;
  body_text: string;
  size_bytes: number;
  attachments: Array<{ name: string; content_type: string }>;
  spam_score: number;
  spf_result: string;
  dkim_result: string;
  dmarc_result: string;
  source_ip: string;
}

const initialSample: SampleMessage = {
  sender: 'sender@example.net',
  recipient: 'user@example.com',
  subject: 'Test message',
  headers: { 'X-Test': 'value' },
  body_text: 'Sample body',
  size_bytes: 1024,
  attachments: [],
  spam_score: 0,
  spf_result: 'pass',
  dkim_result: 'pass',
  dmarc_result: 'pass',
  source_ip: '203.0.113.5',
};
const authResults = [
  'pass',
  'fail',
  'softfail',
  'neutral',
  'none',
  'temperror',
  'permerror',
];

export const RuleTestPanel: React.FC<RuleTestPanelProps> = ({
  client,
  rule,
  ruleId,
  onEnabled,
}) => {
  const { ask, dialog } = useConfirmDialog();
  const [sample, setSample] = useState(initialSample);
  const [headersText, setHeadersText] = useState(
    JSON.stringify(initialSample.headers, null, 2),
  );
  const [attachmentsText, setAttachmentsText] = useState('[]');
  const [queueMessages, setQueueMessages] = useState<QueueMessage[]>([]);
  const [queueItemId, setQueueItemId] = useState('');
  const [result, setResult] = useState<RuleSimulationResult | null>(null);
  const [dryRun, setDryRun] = useState<{
    evaluated: number;
    matched: number;
  } | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void client
      .getQueue({ limit: 50 })
      .then((response) =>
        setQueueMessages(
          response.data.map(({ id, sender, recipient }) => ({
            id,
            sender,
            recipient,
          })),
        ),
      )
      .catch(() => setQueueMessages([]));
  }, [client]);

  useEffect(() => {
    setDryRun(null);
  }, [rule]);

  const updateSample = (field: keyof SampleMessage, value: string | number) => {
    setSample((current) => ({ ...current, [field]: value }));
  };

  const handleSimulate = async () => {
    setBusy(true);
    setMessage('');
    try {
      const parsedHeaders = JSON.parse(headersText) as Record<string, string>;
      const parsedAttachments = JSON.parse(
        attachmentsText,
      ) as SampleMessage['attachments'];
      const response = await client.simulateRule({
        rule,
        use_enabled_ruleset: false,
        ...(queueItemId
          ? { queue_item_id: queueItemId }
          : {
              sample: {
                ...sample,
                headers: parsedHeaders,
                attachments: parsedAttachments,
              },
            }),
      });
      setResult(response.data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Simulation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDryRun = async () => {
    setBusy(true);
    setMessage('');
    setDryRun(null);
    try {
      const response = await client.dryRunRule(rule);
      setDryRun(response.data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Dry run failed');
    } finally {
      setBusy(false);
    }
  };

  const handleEnable = async () => {
    if (!ruleId) {
      setMessage('Save the rule before enabling it.');
      return;
    }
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
      await client.updateRule(ruleId, { ...rule, is_enabled: false });
      await client.setRuleEnabled(ruleId, true);
      onEnabled();
      setMessage('Rule enabled.');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Unable to enable rule',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-label="Test rule">
      {dialog}
      <h2>Test rule</h2>
      {rule.direction === 'outbound' && <p role="note">Outbound dry run is not available yet. Simulation with a sample is available.</p>}
      <label>
        Recent queue message
        <select
          className="input-select"
          aria-label="Recent queue message"
          value={queueItemId}
          onChange={(event) => setQueueItemId(event.target.value)}
        >
          <option value="">Use sample message</option>
          {queueMessages.map((item) => (
            <option key={item.id} value={item.id}>
              {item.sender} → {item.recipient}
            </option>
          ))}
        </select>
      </label>
      {!queueItemId && (
        <SampleMessageForm
          sample={sample}
          headersText={headersText}
          attachmentsText={attachmentsText}
          onSampleChange={updateSample}
          onHeadersChange={setHeadersText}
          onAttachmentsChange={setAttachmentsText}
        />
      )}
      {message && (
        <div className="alert alert-info" role="status">
          {message}
        </div>
      )}
      <div className="header-actions">
        <button
          className="btn btn-secondary"
          type="button"
          disabled={busy}
          onClick={() => void handleSimulate()}
        >
          Simulate
        </button>
        <button
          className="btn btn-secondary"
          type="button"
          disabled={busy || rule.direction === 'outbound'}
          onClick={() => void handleDryRun()}
        >
          {rule.direction === 'outbound' ? 'Dry run unavailable' : 'Dry run'}
        </button>
      </div>
      {dryRun && (
        <div
          className="alert alert-warning"
          role="status"
          data-testid="dry-run-count"
        >
          This rule would have matched {dryRun.matched} of the last{' '}
          {dryRun.evaluated} messages.
          <button
            className="btn btn-primary"
            type="button"
            disabled={busy}
            onClick={() => void handleEnable()}
          >
            Enable rule
          </button>
        </div>
      )}
      {result && <SimulationTrace result={result} />}
    </section>
  );
};

interface SampleMessageFormProps {
  sample: SampleMessage;
  headersText: string;
  attachmentsText: string;
  onSampleChange: (field: keyof SampleMessage, value: string | number) => void;
  onHeadersChange: (value: string) => void;
  onAttachmentsChange: (value: string) => void;
}

const SampleMessageForm: React.FC<SampleMessageFormProps> = ({
  sample,
  headersText,
  attachmentsText,
  onSampleChange,
  onHeadersChange,
  onAttachmentsChange,
}) => (
  <div className="sim-form">
    <label>
      Sender
      <input
        className="input-text"
        value={sample.sender}
        onChange={(event) => onSampleChange('sender', event.target.value)}
      />
    </label>
    <label>
      Recipient
      <input
        className="input-text"
        value={sample.recipient}
        onChange={(event) => onSampleChange('recipient', event.target.value)}
      />
    </label>
    <label>
      Subject
      <input
        className="input-text"
        value={sample.subject}
        onChange={(event) => onSampleChange('subject', event.target.value)}
      />
    </label>
    <label>
      Headers JSON
      <textarea
        className="input-text rule-textarea"
        aria-label="Headers JSON"
        value={headersText}
        onChange={(event) => onHeadersChange(event.target.value)}
      />
    </label>
    <label>
      Body text
      <textarea
        className="input-text rule-textarea"
        value={sample.body_text}
        onChange={(event) => onSampleChange('body_text', event.target.value)}
      />
    </label>
    <label>
      Size bytes
      <input
        className="input-text"
        type="number"
        value={sample.size_bytes}
        onChange={(event) =>
          onSampleChange('size_bytes', Number(event.target.value))
        }
      />
    </label>
    <label>
      Attachments JSON
      <textarea
        className="input-text rule-textarea"
        aria-label="Attachments JSON"
        value={attachmentsText}
        onChange={(event) => onAttachmentsChange(event.target.value)}
      />
    </label>
    <label>
      Spam score
      <input
        className="input-text"
        type="number"
        value={sample.spam_score}
        onChange={(event) =>
          onSampleChange('spam_score', Number(event.target.value))
        }
      />
    </label>
    {(['spf_result', 'dkim_result', 'dmarc_result'] as const).map((field) => (
      <label key={field}>
        {field}
        <select
          className="input-select"
          value={sample[field]}
          onChange={(event) => onSampleChange(field, event.target.value)}
        >
          {authResults.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
    ))}
    <label>
      Source IP
      <input
        className="input-text"
        value={sample.source_ip}
        onChange={(event) => onSampleChange('source_ip', event.target.value)}
      />
    </label>
  </div>
);

const SimulationTrace: React.FC<{ result: RuleSimulationResult }> = ({
  result,
}) => (
  <div data-testid="simulation-result">
    <h3>Disposition: {result.disposition}</h3>
    {result.rules.map((ruleResult, ruleIndex) => (
      <section key={ruleIndex}>
        <h4>
          {ruleResult.rule_name}:{' '}
          {ruleResult.matched ? 'matched' : 'not matched'}
        </h4>
        {ruleResult.conditions.map((condition) => (
          <p key={condition.index}>
            {condition.field} {condition.operator}: expected{' '}
            {String(condition.expected)}, actual {String(condition.actual)} —{' '}
            {condition.result ? 'pass' : 'fail'}
          </p>
        ))}
        <p>
          Actions: {ruleResult.actions.map((action) => action.type).join(', ')}
        </p>
      </section>
    ))}
    <p>
      Final actions:{' '}
      {result.final_actions.map((action) => action.type).join(', ')}
    </p>
  </div>
);

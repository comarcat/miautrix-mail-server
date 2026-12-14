import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComposerView } from '../components/ComposerView';
import { webmailClient } from '../components/WebmailApiClient';

describe('externally-created draft hydration', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it.each([
    ['BodyText only', { body: 'plain draft body' }, 'plain draft body'],
    ['BodyHtml only', { bodyHtml: '<p>html draft body</p>' }, 'html draft body'],
  ])('%s renders its body and an untouched autosave does not rewrite it', async (_name, body, expected) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const save = vi.spyOn(webmailClient, 'upsertDraft').mockResolvedValue({ data: { draftId: 'draft-1', success: true, message: 'Draft saved.' } });
    vi.spyOn(webmailClient, 'getSignatures').mockResolvedValue({ data: [] });
    const { container } = render(
      <ComposerView
        accounts={[{ id: 'mailbox-1', address: 'owner@example.test' }]}
        defaultAccountId="mailbox-1"
        initialState={{ mode: 'draft', draftId: 'draft-1', ...body }}
        onDiscardClick={() => undefined}
        onSendClick={async () => undefined}
      />,
    );

    const editor = container.querySelector('[contenteditable="true"]');
    expect(editor?.textContent).toContain(expected);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(save).not.toHaveBeenCalled();
  });
});

describe('send identities', () => {
  it('selects the addressed alias as the reply From identity', () => {
    vi.spyOn(webmailClient, 'getSignatures').mockResolvedValue({ data: [] });
    const { container } = render(
      <ComposerView
        accounts={[
          { id: 'mailbox-1', address: 'owner@example.test', mailboxId: 'mailbox-1' },
          { id: 'mailbox-1:sales', address: 'sales@example.test', mailboxId: 'mailbox-1' },
        ]}
        defaultAccountId="mailbox-1"
        initialState={{ mode: 'reply', fromAddress: 'sales@example.test' }}
        onDiscardClick={() => undefined}
        onSendClick={async () => undefined}
      />,
    );
    const from = container.querySelector('.from-selector select') as HTMLSelectElement;
    expect(from.value).toBe('mailbox-1:sales');
    expect(from.options[from.selectedIndex].textContent).toBe('sales@example.test');
  });
});

describe('composer discard confirmation', () => {
  it('requires confirmation before discarding a draft', async () => {
    vi.spyOn(webmailClient, 'getSignatures').mockResolvedValue({ data: [] });
    const discardDraft = vi.spyOn(webmailClient, 'discardDraft').mockResolvedValue();
    const onClose = vi.fn();
    render(<ComposerView accounts={[{ id: 'mailbox-1', address: 'owner@example.test' }]} defaultAccountId="mailbox-1"
      initialState={{ mode: 'draft', draftId: 'draft-1' }} onDiscardClick={onClose} onSendClick={async () => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(discardDraft).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: /^Discard$/ }).at(-1)!);
    expect(discardDraft).toHaveBeenCalledWith('mailbox-1', 'draft-1');
  });
});

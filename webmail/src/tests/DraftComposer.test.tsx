import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

describe('responsive composer editor', () => {
  it('keeps the same editor node and typed body when the viewport crosses the mobile breakpoint', async () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 });
    vi.spyOn(webmailClient, 'getSignatures').mockResolvedValue({ data: [] });
    try {
      const { container } = render(<ComposerView accounts={[{ id: 'mailbox-1', address: 'owner@example.test' }]} defaultAccountId="mailbox-1"
        initialState={{ mode: 'draft', bodyHtml: '<p>Starting body</p>' }} onDiscardClick={() => undefined} onSendClick={async () => undefined} />);
      const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
      await waitFor(() => expect(editor.textContent).toContain('Starting body'));
      editor.innerHTML = '<p>Typed before resizing</p>';
      fireEvent.input(editor);
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1280 });
      fireEvent.resize(window);
      expect(container.querySelector('[contenteditable="true"]')).toBe(editor);
      expect(editor.textContent).toContain('Typed before resizing');
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalWidth });
      fireEvent.resize(window);
    }
  });
});

describe('signature serialization', () => {
  it('keeps the delimiter in saved HTML without editor presentation attributes', async () => {
    vi.spyOn(webmailClient, 'getSignatures').mockResolvedValue({ data: [
      { id: 'default', name: 'Default signature', contentText: 'Elena Vargas\nPlatform team', isDefault: true },
    ] });
    const save = vi.spyOn(webmailClient, 'upsertDraft').mockResolvedValue({ data: { draftId: 'draft-signature', success: true, message: 'saved' } });
    render(<ComposerView accounts={[{ id: 'mailbox-1', address: 'owner@example.test' }]} defaultAccountId="mailbox-1"
      initialState={{ mode: 'draft', bodyHtml: '<p>Message body</p>' }} onDiscardClick={() => undefined} onSendClick={async () => undefined} />);
    await screen.findByText('Platform team');
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const savedHtml = save.mock.calls[0][1].bodyHtml ?? '';
    expect(savedHtml).toContain('-- ');
    expect(savedHtml).toContain('<div data-miautrix-signature="true"><br></div>');
    expect(savedHtml).not.toContain('class=');
    expect(savedHtml).not.toContain('style=');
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
    const from = container.querySelectorAll('select')[0] as HTMLSelectElement;
    expect(from.value).toBe('mailbox-1:sales');
    expect(from.options[from.selectedIndex].textContent).toContain('sales@example.test');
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

describe('composer identity signature and reply-all entry point', () => {
  it('switches the auto signature per From identity and accepts reply-all prefill through initialState', async () => {
    vi.spyOn(webmailClient, 'getSignatures').mockResolvedValue({ data: [
      { id: 'default', name: 'Default signature', contentText: 'Kind regards', isDefault: true },
      { id: 'sales', name: 'Sales signature', contentText: 'Sales team', isDefault: false },
    ] });
    const { container } = render(<ComposerView accounts={[
      { id: 'mailbox-1', address: 'owner@example.test', mailboxId: 'mailbox-1' },
      { id: 'mailbox-1:sales', address: 'sales@example.test', mailboxId: 'mailbox-1' },
    ]} defaultAccountId="mailbox-1" initialState={{ mode: 'replyAll', to: 'one@example.test', cc: 'two@example.test', subject: 'Re: Topic', body: 'Quoted message' }}
      onDiscardClick={() => undefined} onSendClick={async () => undefined} />);
    const from = container.querySelectorAll('select')[0] as HTMLSelectElement;
    const signature = container.querySelectorAll('select')[1] as HTMLSelectElement;
    await waitFor(() => expect(signature.options.length).toBe(3));
    fireEvent.change(signature, { target: { value: 'sales' } });
    expect(container.querySelector('[contenteditable="true"]')?.textContent).toContain('Sales team');
    fireEvent.change(from, { target: { value: 'mailbox-1:sales' } });
    expect(signature.value).toBe('default');
    expect(screen.getByText('one@example.test')).toBeInTheDocument();
    expect(screen.getByText('two@example.test')).toBeInTheDocument();
    expect(container.querySelector('input[aria-label="Subject"]')).toHaveValue('Re: Topic');
    expect(container.querySelector('[contenteditable="true"]')?.textContent).toContain('Quoted message');
  });
});

describe('attachment upload rejection', () => {
  it('shows the server rejection detail and leaves the composer open for retry', async () => {
    vi.spyOn(webmailClient, 'getSignatures').mockResolvedValue({ data: [] });
    vi.spyOn(webmailClient, 'upsertDraft').mockResolvedValue({ data: { draftId: 'draft-1', success: true, message: 'saved' } });
    vi.spyOn(webmailClient, 'uploadDraftAttachments').mockRejectedValue(new Error('413 Payload Too Large'));
    const onClose = vi.fn();
    const { container } = render(<ComposerView accounts={[{ id: 'mailbox-1', address: 'owner@example.test' }]} defaultAccountId="mailbox-1"
      onDiscardClick={onClose} onSendClick={async () => undefined} />);
    const input = container.querySelector('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [new File(['payload'], 'report.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findAllByText(/413 Payload Too Large/)).not.toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });
});

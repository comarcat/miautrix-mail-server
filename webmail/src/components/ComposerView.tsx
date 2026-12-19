import React, { useCallback, useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import type { Contact, MailSignature } from '../types';
import { ContactPickerDialog } from './ContactPickerDialog';
import { webmailClient } from './WebmailApiClient';
import { ConfirmDialog } from './ui';
import { useI18n } from '../i18n';
import { ComposeFooter } from './compose/ComposeFooter';
import { ComposeAttachments } from './compose/ComposeAttachments';
import { ComposeRecipients } from './compose/ComposeRecipients';
import { ComposeIdentityHeader } from './compose/ComposeIdentityHeader';
import { ComposeToolbar } from './compose/ComposeToolbar';
import { ComposeEditor } from './compose/ComposeEditor';
import { ComposeImageTools } from './compose/ComposeImageTools';
import { useComposerDraft } from './compose/useComposerDraft';

interface ComposerAccount { id: string; mailboxId?: string; address: string; name?: string }
export interface ComposeInitialState {
  /** Entry point contract for E2: reply/reply-all/forward prefill through `initialState`; pass recipients, subject, quote and draft attachments here. */
  mode: 'new' | 'reply' | 'replyAll' | 'forward' | 'draft';
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  body?: string;
  bodyHtml?: string;
  draftId?: string;
  mailboxId?: string;
  fromAddress?: string;
  attachments?: import('../types').EmailAttachment[];
}
interface ComposerViewProps {
  accounts: ComposerAccount[]; defaultAccountId: string; initialState?: ComposeInitialState; contacts?: Contact[];
  onDiscardClick: () => void;
  onSendClick: (message: { mailboxId: string; from: string; to: string; cc?: string; bcc?: string; subject: string; body: string; bodyHtml?: string }) => Promise<void>;
  onSent?: () => void;
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const textToHtml = (value: string) => value.split(/\n/).map((line) => line ? `<div>${escapeHtml(line)}</div>` : '<div><br></div>').join('');
const htmlToText = (value: string) => { const el = document.createElement('div'); el.innerHTML = value; return (el.innerText || el.textContent || '').replace(/ /g, ' '); };
const formatAttachmentSize = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
const quoteSeparator = '<div data-miautrix-quote-separator="true"><br></div>';
const signatureHtml = (signature?: MailSignature | null) => {
  if (!signature) return '';
  const content = DOMPurify.sanitize(signature.contentHtml?.trim() || textToHtml(signature.contentText.trim()));
  return `<div data-miautrix-signature="true"><br></div><div data-miautrix-signature="true">-- </div><div data-miautrix-signature="true">${content}</div>`;
};
const stripSignature = (html: string) => { const el = document.createElement('div'); el.innerHTML = html; el.querySelectorAll('[data-miautrix-signature="true"]').forEach((n) => n.remove()); return el.innerHTML; };
const signatureBlocks = (html: string) => { const root = document.createElement('div'); root.innerHTML = html; return [...root.querySelectorAll('[data-miautrix-signature="true"]')].map((node) => node.outerHTML).join(''); };
const insertSignatureBeforeQuote = (html: string, signature?: MailSignature | null) => {
  const sig = signatureHtml(signature);
  const clean = stripSignature(html);
  if (!sig) return clean;
  const quoteIndex = clean.indexOf(quoteSeparator);
  return quoteIndex >= 0 ? `${clean.slice(0, quoteIndex)}${sig}${clean.slice(quoteIndex)}` : `${clean}${sig}`;
};

export const ComposerView: React.FC<ComposerViewProps> = ({ accounts, defaultAccountId, initialState, contacts = [], onDiscardClick, onSendClick, onSent }) => {
  const { t } = useI18n();
  const initialFromId = initialState?.fromAddress
    ? accounts.find((account) => account.address.toLowerCase() === initialState.fromAddress?.toLowerCase())?.id
      ?? defaultAccountId
    : initialState?.mailboxId ?? defaultAccountId;
  const [fromMailboxId, setFromMailboxId] = useState(initialFromId);
  const [fromAddress, setFromAddress] = useState(accounts.find((account) => account.id === initialFromId)?.address ?? '');
  const [to, setTo] = useState(initialState?.to ?? '');
  const [cc, setCc] = useState(initialState?.cc ?? '');
  const [bcc, setBcc] = useState(initialState?.bcc ?? '');
  const [showCc, setShowCc] = useState(!!initialState?.cc?.trim());
  const [showBcc, setShowBcc] = useState(!!initialState?.bcc?.trim());
  const [contactPickerTarget, setContactPickerTarget] = useState<'to' | 'cc' | 'bcc' | null>(null);
  const [subject, setSubject] = useState(initialState?.subject ?? '');
  const [bodyHtml, setBodyHtml] = useState(initialState?.bodyHtml ?? textToHtml(initialState?.body ?? ''));
  const [plainMode, setPlainMode] = useState(false);
  const draft = useComposerDraft(initialState);
  const { draftId, setDraftId, persistedAttachments, setPersistedAttachments, pendingAttachments, setPendingAttachments,
    pendingAttachmentsRef, isUploadingAttachments, setIsUploadingAttachments, uploadError, setUploadError, uploadGeneration, setUploadGeneration } = draft;
  const [status, setStatus] = useState(initialState?.draftId ? t('compose.draftLoaded') : t('compose.draftNotSaved'));
  const [signatures, setSignatures] = useState<MailSignature[]>([]);
  const [signatureId, setSignatureId] = useState('');
  const [signatureByIdentity, setSignatureByIdentity] = useState<Record<string, string>>({});
  const [signatureEdited, setSignatureEdited] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [identityOptions, setIdentityOptions] = useState<Record<string, import('../types').SendIdentity[]>>({});
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const editorWrapRef = useRef<HTMLDivElement | null>(null);
  const autosaveRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dirtyRef = useRef(false);

  const contextMenuImageRef = useRef<HTMLImageElement | null>(null);
  const [contextMenu, setContextMenu] = useState<{ baseWidthPx: number } | null>(null);
  const [imageWidthPercentInput, setImageWidthPercentInput] = useState<string>('100');
  const [imageWidthPercentError, setImageWidthPercentError] = useState<string | null>(null);

  const selectedAccount = accounts.find((a) => a.id === fromMailboxId) ?? accounts[0];
  const identities = selectedAccount ? identityOptions[selectedAccount.mailboxId ?? selectedAccount.id] ?? [] : [];
  const selectedSignature = signatures.find((s) => s.id === signatureId) ?? null;
  const currentHtml = useCallback(() => bodyRef.current?.innerHTML ?? '', []);
  const setEditorHtml = useCallback((html: string) => { const safeHtml = DOMPurify.sanitize(html); setBodyHtml(safeHtml); if (bodyRef.current) bodyRef.current.innerHTML = safeHtml; }, []);
  const finalHtml = useCallback(() => insertSignatureBeforeQuote(currentHtml(), selectedSignature), [currentHtml, selectedSignature]);
  const currentRecipientValue = () => contactPickerTarget === 'cc' ? cc : contactPickerTarget === 'bcc' ? bcc : to;
  const applyContactSelection = (emails: string[]) => {
    const unique = new Set(currentRecipientValue().split(',').map((value) => value.trim()).filter(Boolean));
    emails.forEach((email) => unique.add(email.trim().toLowerCase()));
    const value = [...unique].join(', ');
    if (contactPickerTarget === 'cc') setCc(value);
    else if (contactPickerTarget === 'bcc') setBcc(value);
    else setTo(value);
    setContactPickerTarget(null);
  };

  useEffect(() => {
    let cancelled = false;
    webmailClient.getSignatures().then((res) => {
      if (cancelled) return;
      setSignatures(res.data);
      const defaultId = res.data.find((s) => s.isDefault)?.id ?? res.data[0]?.id ?? '';
      setSignatureId(defaultId);
      setSignatureByIdentity(Object.fromEntries(accounts.map((account) => [account.address, defaultId])));
    }).catch(() => setSignatures([]));
    return () => { cancelled = true; };
  }, [accounts]);
  // Fetch the shared signature catalog when mailbox options change.
  // oxlint-disable-next-line react/set-state-in-effect -- Network response hydrates API-backed options.
  useEffect(() => {
    const mailboxId = selectedAccount?.mailboxId ?? selectedAccount?.id;
    if (!mailboxId || identityOptions[mailboxId]) return;
    webmailClient.getSendIdentities(mailboxId).then(({ data }) => setIdentityOptions((current) => ({ ...current, [mailboxId]: data }))).catch(() => undefined);
  }, [selectedAccount?.id, selectedAccount?.mailboxId, identityOptions]);
  // Replace only the untouched generated signature when identity selection changes.
  useEffect(() => {
    if (signatureEdited) return;
    const cleanBody = stripSignature(currentHtml());
    // oxlint-disable-next-line react/set-state-in-effect -- Refresh generated signature only when its dependencies change.
    setEditorHtml(insertSignatureBeforeQuote(cleanBody, selectedSignature));
  }, [signatureEdited, currentHtml, selectedSignature, signatureId, signatures.length, selectedAccount?.id, fromAddress, setEditorHtml]);

  const saveDraft = useCallback(async () => {
    if (!selectedAccount) return null;
    const html = finalHtml();
    const res = await webmailClient.upsertDraft(selectedAccount.mailboxId ?? selectedAccount.id, { draftId, from: fromAddress || selectedAccount.address, to, cc, bcc, subject: subject || t('compose.noSubject'), body: htmlToText(html), bodyHtml: plainMode ? undefined : html });
    const result = (res as any)?.data ?? res;
    const id = result?.draftId ?? result?.draft_id;
    if (id) setDraftId(id);
    dirtyRef.current = false;
    setStatus(t('compose.draftSaved', { time: new Date().toLocaleTimeString() }));
    return (id ?? null) as string | null;
  }, [selectedAccount, fromAddress, to, cc, bcc, subject, draftId, finalHtml, plainMode, t, setDraftId]);
  const uploadPendingAttachments = useCallback(async (draftIdToUse: string) => {
    if (!selectedAccount) return;
    const files = pendingAttachmentsRef.current;
    if (!files.length) return;

    const gen = uploadGeneration;
    setIsUploadingAttachments(true);
    setUploadError(null);

    try {
      const res = await webmailClient.uploadDraftAttachments(selectedAccount.mailboxId ?? selectedAccount.id, draftIdToUse, files);
      if (gen !== uploadGeneration) return; // stale upload; ignore

      setPersistedAttachments(res.data);
      setPendingAttachments([]);
      pendingAttachmentsRef.current = [];
    } catch (e) {
      const details = e instanceof Error ? e.message : t('common.unknownError');
      setUploadError(t('compose.uploadRejected', { error: details }));
      // Keep pending files so user can retry.
      throw e;
    } finally {
      setIsUploadingAttachments(false);
    }
  }, [selectedAccount, uploadGeneration, pendingAttachmentsRef, t, setIsUploadingAttachments, setPendingAttachments, setPersistedAttachments, setUploadError]);

  const handleSaveDraftAndClose = async () => {
    const id = await saveDraft();
    if (!id) return;
    await uploadPendingAttachments(id);
    onDiscardClick();
  };
  useEffect(() => {
    let cancelled = false;
    if (autosaveRef.current) clearTimeout(autosaveRef.current);
    const scheduleAutosave = () => {
      if (cancelled) return;
      autosaveRef.current = setTimeout(async () => {
        try {
          const hasText = to.trim() || cc.trim() || bcc.trim() || subject.trim() || htmlToText(currentHtml()).trim() || pendingAttachments.length > 0;
          if (selectedAccount && dirtyRef.current && hasText) {
            const id = await saveDraft();
            if (id) {
              const gen = uploadGeneration + 1;
              setUploadGeneration(gen);
              await uploadPendingAttachments(id);
            }
          }
        } catch (e) {
          setStatus(t('compose.draftSaveFailed', { error: e instanceof Error ? e.message : t('common.unknownError') }));
        } finally {
          scheduleAutosave();
        }
      }, 30_000);
    };
    scheduleAutosave();
    return () => {
      cancelled = true;
      if (autosaveRef.current) clearTimeout(autosaveRef.current);
      autosaveRef.current = null;
    };
  }, [selectedAccount, fromAddress, to, cc, bcc, subject, bodyHtml, signatureId, draftId, uploadGeneration,
    currentHtml, pendingAttachments.length, saveDraft, uploadPendingAttachments, setUploadGeneration, t]);

  const command = (name: string, value?: string) => {
    bodyRef.current?.focus();
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(name, false, value);
    setBodyHtml(currentHtml());
  };
  const toggleItalic = () => {
    const editor = bodyRef.current;
    if (!editor) return;

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    // Collapsed selection: fall back to browser behavior, but enforce visible italic.
    if (selection.isCollapsed) {
      bodyRef.current?.focus();
      document.execCommand('italic', false);

      // Browser may create <i> without inline styling; force it so CSS resets can't neutralize it.
      const applyInlineItalic = () => {
        const sel = window.getSelection();
        const anchorEl = sel?.anchorNode instanceof Element
          ? (sel.anchorNode as Element)
          : sel?.anchorNode?.parentElement;
        const ital = anchorEl?.closest?.('i,em') as HTMLElement | null;
        if (ital) {
          ital.style.fontStyle = 'italic';
          setBodyHtml(currentHtml());
        }
      };

      // Let the DOM update from execCommand first.
      window.requestAnimationFrame(applyInlineItalic);
      return;
    }

    const closestEm = (node: Node | null): HTMLElement | null => {
      if (!node) return null;
      const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
      if (!el) return null;
      return el.closest('em');
    };

    const startEm = closestEm(selection.anchorNode);
    const endEm = closestEm(selection.focusNode);

    // If the selection is already fully inside the same <em>, unwrap it.
    if (startEm && startEm === endEm) {
      const em = startEm; // may be <em>

      // Also unwrap <i> if browser used it.
      const startI = selection.anchorNode instanceof Element ? (selection.anchorNode.closest('i')) : null;
      const endI = selection.focusNode instanceof Element ? (selection.focusNode.closest('i')) : null;
      if (startI && startI === endI) {
        const i = startI as HTMLElement;
        const parent = i.parentNode;
        if (parent) {
          while (i.firstChild) parent.insertBefore(i.firstChild, i);
          parent.removeChild(i);
        }
        selection.removeAllRanges();
        const newRange = document.createRange();
        if (parent) {
          newRange.selectNodeContents(parent);
          selection.addRange(newRange);
        }
        setBodyHtml(currentHtml());
        return;
      }

      // Normal unwrap for <em>.
      // (We also set inline fontStyle on wrap, but unwrap is CSS-agnostic.)
      // Ensure unwrap uses the element we just created.
      // (We also set inline fontStyle on wrap, but unwrap is CSS-agnostic.)
      if (em.style?.fontStyle) em.style.fontStyle = '';
      const parent = em.parentNode;
      if (parent) {
        while (em.firstChild) parent.insertBefore(em.firstChild, em);
        parent.removeChild(em);
      }

      selection.removeAllRanges();
      const newRange = document.createRange();
      if (parent) {
        newRange.selectNodeContents(parent);
        selection.addRange(newRange);
      }
      setBodyHtml(currentHtml());
      return;
    }

    // Otherwise wrap the selected contents in <em>.
    const contents = range.extractContents();
    const em = document.createElement('em');
    // Force italic even if any global CSS resets <em> styling.
    em.style.fontStyle = 'italic';
    em.appendChild(contents);
    range.insertNode(em);

    selection.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(em);
    selection.addRange(newRange);

    setBodyHtml(currentHtml());
  };
  const clampToPct = (pct: number) => Math.max(1, Math.min(100, Math.round(pct)));

  const applyContextMenuWidth = (pct: number) => {
    if (!contextMenu) return;
    const safePct = clampToPct(pct);

    // Persist as pixel width (HTML `width` attribute is pixels, not %).
    const basePx = Math.max(1, Math.round(contextMenu.baseWidthPx));
    const nextPx = Math.max(1, Math.round((basePx * safePct) / 100));

    const image = contextMenuImageRef.current;
    if (!image) return;
    image.setAttribute('width', String(nextPx));
    image.style.width = `${nextPx}px`;
    image.style.height = 'auto';

    setContextMenu(null);
    setImageWidthPercentError(null);
    commitBodyHtml();
  };

  const commitBodyHtml = () => setBodyHtml(currentHtml());

  const handleSend = async () => {
    if (!selectedAccount) return;
    const html = finalHtml();
    const text = htmlToText(html);
    setStatus(t('compose.sending'));

    try {
      const id = await saveDraft();
      const draftIdToUse = draftId ?? id;
      if (!draftIdToUse) {
        // Fallback: send via old path if server didn't return a draft id.
        await onSendClick({ mailboxId: selectedAccount.mailboxId ?? selectedAccount.id, from: fromAddress || selectedAccount.address, to, cc, bcc, subject: subject || t('compose.noSubject'), body: text, bodyHtml: plainMode ? undefined : html });
      } else {
        if (pendingAttachmentsRef.current.length && !isUploadingAttachments) {
          await uploadPendingAttachments(draftIdToUse);
        }
        await webmailClient.sendDraft(selectedAccount.mailboxId ?? selectedAccount.id, draftIdToUse, { from: fromAddress || selectedAccount.address, to, cc, bcc, subject: subject || t('compose.noSubject'), body: text, bodyHtml: plainMode ? undefined : html });
      }

      if (autosaveRef.current) clearInterval(autosaveRef.current);
      setStatus(t('compose.sent'));
      onSent?.();
      onDiscardClick();
    } catch (err) {
      setStatus(t('compose.sendFailed', { error: err instanceof Error ? err.message : t('common.unknownError') }));
    }
  };
  const handleDiscard = async () => { if (selectedAccount && draftId) await webmailClient.discardDraft(selectedAccount.mailboxId ?? selectedAccount.id, draftId).catch(() => undefined); onDiscardClick(); };
  const queueAttachments = (files: File[]) => {
    if (files.length) { pendingAttachmentsRef.current = [...pendingAttachmentsRef.current, ...files]; setPendingAttachments([...pendingAttachmentsRef.current]); dirtyRef.current = true; setUploadError(null); }
  };
  const switchIdentity = (identityKey: string) => {
    dirtyRef.current = true;
    const account = accounts.find((item) => item.id === identityKey || item.address === identityKey);
    const address = account?.address ?? identityKey;
    if (account) setFromMailboxId(account.id);
    setFromAddress(address);
    if (!signatureEdited) setSignatureId(signatureByIdentity[address] ?? signatures.find((signature) => signature.isDefault)?.id ?? '');
  };

  return <div
    className={`webmail-layout compose-shell min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body antialiased ${draggingFiles ? 'compose-drop-active' : ''}`}
    onDragOver={(event) => { event.preventDefault(); setDraggingFiles(true); }}
    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDraggingFiles(false); }}
    onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); queueAttachments(Array.from(event.dataTransfer.files)); }}
  >
    <ComposeFooter title={t('nav.newMessage')} sendLabel={t('compose.send')} discardLabel={t('compose.discard')} saveLabel={t('compose.saveDraft')} closeLabel={t('compose.close')} attachLabel={t('compose.attach')}
      onSend={handleSend} onDiscard={() => setDiscardOpen(true)} onSave={() => void handleSaveDraftAndClose().catch((error) => setStatus(t('compose.draftSaveFailed', { error: error.message })))}
      onClose={() => void handleSaveDraftAndClose().catch((error) => setStatus(t('compose.draftSaveFailed', { error: error.message })))} onAttach={() => fileInputRef.current?.click()} saving={isUploadingAttachments} />
    <main className="compose-content flex-1 py-gutter-xl px-gutter-lg">
      <div className="compose-card max-w-4xl mx-auto bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden flex flex-col">
        <div className="flex items-center justify-end px-gutter-lg py-gutter-xs"><span className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{status}</span></div>
        <ComposeIdentityHeader accounts={accounts} identities={identities} defaultAccountId={defaultAccountId} selectedAddress={fromAddress}
          signatureId={signatureId} signatures={signatures} signatureByIdentity={signatureByIdentity} onIdentity={switchIdentity}
          onSignature={(value) => { dirtyRef.current = true; setSignatureId(value); setSignatureByIdentity((current) => ({ ...current, [fromAddress]: value })); }} />
        <ComposeRecipients contacts={contacts} to={to} cc={cc} bcc={bcc} showCc={showCc} showBcc={showBcc} subject={subject}
          onTo={setTo} onCc={setCc} onBcc={setBcc} onSubject={setSubject} onCcToggle={() => setShowCc((value) => !value)}
          onBccToggle={() => setShowBcc((value) => !value)} onContacts={setContactPickerTarget} markDirty={() => { dirtyRef.current = true; }}
          labels={{ to: t('compose.recipientTo'), cc: t('compose.recipientCc'), bcc: t('compose.recipientBcc'), subject: t('compose.subject'), contacts: t('compose.contacts'), recipientsPlaceholder: t('compose.recipientsPlaceholder') }} />

    {contactPickerTarget && (
      <ContactPickerDialog
        open={!!contactPickerTarget}
        target={contactPickerTarget}
        contacts={contacts}
        contactFilter={(contact) => contact.kind !== 'service'}
        currentValue={currentRecipientValue()}
        onApply={applyContactSelection}
        onClose={() => setContactPickerTarget(null)}
      />
    )}

      <ComposeAttachments persisted={persistedAttachments} pending={pendingAttachments} error={uploadError} formatSize={formatAttachmentSize}
        removeLabel={t('compose.removeAttachment')} errorLabel={t('compose.attachmentFailed')} attachmentsLabel={t('compose.attachments')}
        removePersisted={(attachment) => {
          if (!selectedAccount || !draftId) return;
          void webmailClient.deleteDraftAttachment(selectedAccount.mailboxId ?? selectedAccount.id, draftId, attachment.id)
            .catch(() => undefined).finally(() => setPersistedAttachments((current) => current.filter((item) => item.id !== attachment.id)));
        }}
        removePending={(index) => { pendingAttachmentsRef.current = pendingAttachmentsRef.current.filter((_, itemIndex) => itemIndex !== index); setPendingAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index)); }} />
      <ComposeToolbar plainMode={plainMode} onTogglePlain={() => { setEditorHtml(textToHtml(htmlToText(currentHtml()))); setPlainMode((value) => !value); dirtyRef.current = true; }}
        onCommand={(commandName) => command(commandName)} onItalic={toggleItalic}
        onLink={() => { setLinkUrl('https://'); setLinkDialogOpen(true); }} onAttach={() => fileInputRef.current?.click()} onImage={() => imageInputRef.current?.click()} />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="compose-file-input"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          queueAttachments(files);
          e.currentTarget.value = '';
          setUploadError(null);
        }}
      />
      <input ref={imageInputRef} type="file" accept="image/*" className="compose-file-input" onChange={(event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => command('insertImage', String(reader.result));
        reader.readAsDataURL(file);
      }} />
      <ComposeEditor editorRef={bodyRef} wrapRef={editorWrapRef} plainMode={plainMode} placeholder={t('compose.typeBody')}
        initialHtml={DOMPurify.sanitize(initialState?.bodyHtml ?? textToHtml(initialState?.body ?? ''))}
        onInput={() => {
          dirtyRef.current = true;
          setSignatureEdited(signatureBlocks(currentHtml()) !== signatureBlocks(signatureHtml(selectedSignature)));
          setBodyHtml(currentHtml());
        }}
        onContextMenu={(event) => {
          const image = event.target instanceof Element ? event.target.closest('img') as HTMLImageElement | null : null;
          if (!image) return;
          event.preventDefault();
          const imageWidth = image.getBoundingClientRect().width;
          contextMenuImageRef.current = image;
          setContextMenu({ baseWidthPx: imageWidth });
          const widthAttribute = image.getAttribute('width');
          if (widthAttribute && imageWidth > 0) setImageWidthPercentInput(String(clampToPct(Math.round((Number.parseInt(widthAttribute, 10) / imageWidth) * 100))));
          else setImageWidthPercentInput('100');
        }}>

      <ComposeImageTools open={!!contextMenu}
          value={imageWidthPercentInput} error={imageWidthPercentError} onChange={(value) => {
            setImageWidthPercentInput(value);
            const percent = Number.parseFloat(value);
            setImageWidthPercentError(!Number.isFinite(percent) || percent < 1 || percent > 100 ? t('compose.invalidPercent') : null);
          }} onApply={applyContextMenuWidth} onAuto={() => {
            const image = contextMenuImageRef.current;
            if (!contextMenu || !image) return;
            image.removeAttribute('width');
            image.style.width = 'auto';
            setContextMenu(null); setImageWidthPercentError(null); commitBodyHtml();
          }} onClose={() => { setContextMenu(null); setImageWidthPercentError(null); }} />
      </ComposeEditor>
      <div className="compose-status" role="status">{t('compose.autosaveStatus', { status })}</div>
      <ConfirmDialog open={linkDialogOpen} title={t('compose.insertLink')} message={t('compose.linkUrlPrompt')}
        input={{ label: t('compose.linkUrl'), initialValue: linkUrl }} confirmLabel={t('compose.insert')}
        onConfirm={(value) => { if (value) command('createLink', value); setLinkDialogOpen(false); }}
        onCancel={() => setLinkDialogOpen(false)} />
      <ConfirmDialog open={discardOpen} title={t('compose.discardTitle')} message={t('compose.discardMessage')}
        confirmLabel={t('compose.discard')} tone="danger" onConfirm={() => { setDiscardOpen(false); void handleDiscard(); }} onCancel={() => setDiscardOpen(false)} />
      </div>
    </main>
  </div>;
};

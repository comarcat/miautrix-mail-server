import React, { useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import type { Contact, MailSignature } from '../types';
import { ContactPickerDialog } from './ContactPickerDialog';
import { webmailClient } from './WebmailApiClient';
import { ConfirmDialog } from './common/ConfirmDialog';
import { RecipientChips } from './compose/RecipientChips';
import { useI18n } from '../i18n';

interface ComposerAccount { id: string; mailboxId?: string; address: string; name?: string }
export interface ComposeInitialState {
  mode: 'new' | 'reply' | 'forward' | 'draft';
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
  const [draftId, setDraftId] = useState<string | null>(initialState?.draftId ?? null);
  const [status, setStatus] = useState('Draft not saved yet');
  const [signatures, setSignatures] = useState<MailSignature[]>([]);
  const [signatureId, setSignatureId] = useState('');
  const [signatureEdited, setSignatureEdited] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [identityOptions, setIdentityOptions] = useState<Record<string, import('../types').SendIdentity[]>>({});
  const [persistedAttachments, setPersistedAttachments] = useState<import('../types').EmailAttachment[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<File[]>([]);
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadGeneration, setUploadGeneration] = useState(0);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const pendingAttachmentsRef = useRef<File[]>([]);

  useEffect(() => {
    // Hydrate persisted attachments when composer is opened for a draft.
    // (InitialState effect already sets persistedAttachments, but this keeps it robust for mode changes.)
    if (initialState?.attachments) {
      setPersistedAttachments(initialState.attachments);
    }
  }, [initialState?.attachments]);

  useEffect(() => {
    // Keep ref in sync with state for upload.
    pendingAttachmentsRef.current = pendingAttachments;
  }, [pendingAttachments]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const editorWrapRef = useRef<HTMLDivElement | null>(null);
  const autosaveRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dirtyRef = useRef(false);

  const selectedImageElRef = useRef<HTMLImageElement | null>(null);
  const [selectedImageBox, setSelectedImageBox] = useState<null | { left: number; top: number; width: number; height: number; img: HTMLImageElement }>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; img: HTMLImageElement; baseWidthPx: number } | null>(null);
  const [imageWidthPercentInput, setImageWidthPercentInput] = useState<string>('100');
  const [imageWidthPercentError, setImageWidthPercentError] = useState<string | null>(null);

  const selectedAccount = accounts.find((a) => a.id === fromMailboxId) ?? accounts[0];
  const identities = selectedAccount ? identityOptions[selectedAccount.mailboxId ?? selectedAccount.id] ?? [] : [];
  const selectedSignature = signatures.find((s) => s.id === signatureId) ?? null;
  const currentHtml = () => bodyRef.current?.innerHTML ?? bodyHtml;
  const setEditorHtml = (html: string) => { const safeHtml = DOMPurify.sanitize(html); setBodyHtml(safeHtml); if (bodyRef.current) bodyRef.current.innerHTML = safeHtml; };
  const finalHtml = () => insertSignatureBeforeQuote(currentHtml(), selectedSignature);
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
    const matchingIdentity = initialState?.fromAddress ? accounts.find((account) => account.address.toLowerCase() === initialState.fromAddress?.toLowerCase()) : undefined;
    const account = matchingIdentity ?? accounts.find((item) => item.id === (initialState?.mailboxId ?? defaultAccountId)) ?? accounts[0];
    if (account) { setFromMailboxId(account.id); setFromAddress(initialState?.fromAddress ?? account.address); }
  }, [accounts, defaultAccountId, initialState?.mailboxId, initialState?.fromAddress]);
  useEffect(() => {
    dirtyRef.current = false;
    setTo(initialState?.to ?? ''); setCc(initialState?.cc ?? ''); setBcc(initialState?.bcc ?? '');
    setShowCc(!!initialState?.cc?.trim()); setShowBcc(!!initialState?.bcc?.trim()); setSubject(initialState?.subject ?? '');
    setEditorHtml(initialState?.bodyHtml ?? textToHtml(initialState?.body ?? ''));
    setPersistedAttachments(initialState?.attachments ?? []);
    setPendingAttachments([]);
    pendingAttachmentsRef.current = [];
    setIsUploadingAttachments(false);
    setUploadError(null);
    setUploadGeneration((g) => g + 1);
    setDraftId(initialState?.draftId ?? null);
    setSignatureEdited(false);
    setStatus(initialState?.draftId ? 'Draft loaded' : 'Draft not saved yet');
  }, [initialState]);
  useEffect(() => { if (accounts.length && !accounts.some((a) => a.id === fromMailboxId)) setFromMailboxId(defaultAccountId || accounts[0].id); }, [accounts, defaultAccountId, fromMailboxId]);
  useEffect(() => {
    let cancelled = false;
    webmailClient.getSignatures().then((res) => {
      if (cancelled) return;
      setSignatures(res.data);
      setSignatureId(res.data.find((s) => s.isDefault)?.id ?? res.data[0]?.id ?? '');
    }).catch(() => setSignatures([]));
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const mailboxId = selectedAccount?.mailboxId ?? selectedAccount?.id;
    if (!mailboxId || identityOptions[mailboxId]) return;
    webmailClient.getSendIdentities(mailboxId).then(({ data }) => setIdentityOptions((current) => ({ ...current, [mailboxId]: data }))).catch(() => undefined);
  }, [selectedAccount?.id, selectedAccount?.mailboxId, identityOptions]);
  useEffect(() => {
    if (signatureEdited) return;
    const cleanBody = stripSignature(currentHtml());
    setEditorHtml(insertSignatureBeforeQuote(cleanBody, selectedSignature));
  }, [signatureId, signatures.length, selectedAccount?.id, fromAddress]);

  const saveDraft = async () => {
    if (!selectedAccount) return null;
    const html = finalHtml();
    const res = await webmailClient.upsertDraft(selectedAccount.mailboxId ?? selectedAccount.id, { draftId, from: fromAddress || selectedAccount.address, to, cc, bcc, subject: subject || '(No Subject)', body: htmlToText(html), bodyHtml: plainMode ? undefined : html });
    const result = (res as any)?.data ?? res;
    const id = result?.draftId ?? result?.draft_id;
    if (id) setDraftId(id);
    dirtyRef.current = false;
    setStatus(`Draft saved ${new Date().toLocaleTimeString()}`);
    return (id ?? null) as string | null;
  };
  const uploadPendingAttachments = async (draftIdToUse: string) => {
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
      const msg = e instanceof Error ? e.message : 'Unknown attachment upload error';
      setUploadError(msg);
      // Keep pending files so user can retry.
    } finally {
      setIsUploadingAttachments(false);
    }
  };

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
          setStatus(`Draft save failed: ${e instanceof Error ? e.message : 'Unknown error'}`);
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
  }, [selectedAccount?.id, fromAddress, to, cc, bcc, subject, bodyHtml, signatureId, draftId, uploadGeneration]);

  const command = (name: string, value?: string) => {
    bodyRef.current?.focus();
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(name, false, value);
    setBodyHtml(currentHtml());
  };
  const toolbarMouseDown = (name: string, value?: string) => (e: React.MouseEvent<HTMLButtonElement>) => { e.preventDefault(); command(name, value); };
  const toggleItalic = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();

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
  const resizeStateRef = useRef<null | { startX: number; startWidth: number; img: HTMLImageElement }>(null);

  const clampToPct = (pct: number) => Math.max(1, Math.min(100, Math.round(pct)));

  const applyContextMenuWidth = (pct: number) => {
    if (!contextMenu) return;
    const safePct = clampToPct(pct);

    // Persist as pixel width (HTML `width` attribute is pixels, not %).
    const basePx = Math.max(1, Math.round(contextMenu.baseWidthPx));
    const nextPx = Math.max(1, Math.round((basePx * safePct) / 100));

    contextMenu.img.setAttribute('width', String(nextPx));
    contextMenu.img.style.width = `${nextPx}px`;
    contextMenu.img.style.height = 'auto';

    setContextMenu(null);
    setImageWidthPercentError(null);
    commitBodyHtml();
  };

  const updateSelectedImageBox = (img: HTMLImageElement) => {
    const wrap = editorWrapRef.current;
    if (!wrap) return;

    const imgRect = img.getBoundingClientRect();
    const wrapRect = wrap.getBoundingClientRect();

    // Position relative to the editor wrap.
    const left = imgRect.left - wrapRect.left;
    const top = imgRect.top - wrapRect.top;

    setSelectedImageBox({
      left,
      top,
      width: imgRect.width,
      height: imgRect.height,
      img,
    });
  };

  const selectImageFromSelection = () => {
    const editor = bodyRef.current;
    if (!editor) return;

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    const anchorEl = selection.anchorNode instanceof Element
      ? selection.anchorNode
      : selection.anchorNode?.parentElement;

    const img = anchorEl?.closest?.('img') as HTMLImageElement | null;

    // Guard against unnecessary state updates
    if (selectedImageBox?.img === img) return;

    if (!img) {
      selectedImageElRef.current = null;
      setSelectedImageBox(null);
      return;
    }

    selectedImageElRef.current = img;
    updateSelectedImageBox(img);
  };

  const commitBodyHtml = () => setBodyHtml(currentHtml());

  const beginResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const img = selectedImageBox?.img;
    if (!img) return;

    const startX = e.clientX;
    const startWidth = img.getBoundingClientRect().width;
    resizeStateRef.current = { startX, startWidth, img };

    const onMove = (ev: MouseEvent) => {
      const st = resizeStateRef.current;
      if (!st) return;

      const delta = ev.clientX - st.startX;
      const nextWidth = Math.max(40, Math.round(st.startWidth + delta));

      // Persist as width attribute so it survives email render.
      img.setAttribute('width', String(nextWidth));
      img.style.width = `${nextWidth}px`;
      img.style.height = 'auto';

      updateSelectedImageBox(img);
      commitBodyHtml();
    };

    const onUp = () => {
      resizeStateRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      commitBodyHtml();
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleSend = async () => {
    if (!selectedAccount) return;
    const html = finalHtml();
    const text = htmlToText(html);
    setStatus('Sending...');

    try {
      const id = await saveDraft();
      const draftIdToUse = draftId ?? id;
      if (!draftIdToUse) {
        // Fallback: send via old path if server didn't return a draft id.
        await onSendClick({ mailboxId: selectedAccount.mailboxId ?? selectedAccount.id, from: fromAddress || selectedAccount.address, to, cc, bcc, subject, body: text, bodyHtml: plainMode ? undefined : html });
      } else {
        if (pendingAttachmentsRef.current.length && !isUploadingAttachments) {
          await uploadPendingAttachments(draftIdToUse);
        }
        await webmailClient.sendDraft(selectedAccount.mailboxId ?? selectedAccount.id, draftIdToUse, { from: fromAddress || selectedAccount.address, to, cc, bcc, subject: subject || '(No Subject)', body: text, bodyHtml: plainMode ? undefined : html });
      }

      if (autosaveRef.current) clearInterval(autosaveRef.current);
      setStatus('Sent');
      onSent?.();
      onDiscardClick();
    } catch (err) {
      setStatus(`Send failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };
  const handleDiscard = async () => { if (selectedAccount && draftId) await webmailClient.discardDraft(selectedAccount.mailboxId ?? selectedAccount.id, draftId).catch(() => undefined); onDiscardClick(); };
  const queueAttachments = (files: File[]) => {
    if (files.length) { pendingAttachmentsRef.current = [...pendingAttachmentsRef.current, ...files]; setPendingAttachments([...pendingAttachmentsRef.current]); dirtyRef.current = true; setUploadError(null); }
  };
  const switchIdentity = (identityKey: string) => {
    dirtyRef.current = true;
    const account = accounts.find((item) => item.id === identityKey || item.address === identityKey);
    if (account) { setFromMailboxId(account.id); setFromAddress(account.address); }
    else setFromAddress(identityKey);
    if (!signatureEdited) setSignatureId(signatures.find((signature) => signature.isDefault)?.id ?? '');
  };

  return <div className={`webmail-layout compose-shell ${draggingFiles ? 'compose-drop-active' : ''}`} onDragOver={(event) => { event.preventDefault(); setDraggingFiles(true); }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDraggingFiles(false); }} onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); queueAttachments(Array.from(event.dataTransfer.files)); }}>
    <div className="wm-header" style={{ padding: '10px 18px', borderBottom: '1px solid var(--neutral-border)' }}><div className="wm-compose-actions" style={{ marginBottom: 0 }}>
      <button type="button" className="btn-send-main" onClick={handleSend}>Send</button>
      <button type="button" className="btn btn-secondary" style={{ padding: '8px 14px' }} onClick={() => setDiscardOpen(true)}>Discard</button>
      <button type="button" className="btn btn-secondary" style={{ padding: '8px 14px' }} onClick={() => void handleSaveDraftAndClose().catch((e) => setStatus(`Draft save failed: ${e.message}`))}>Save Draft</button>
    </div></div>
    <div style={{ flex: 1, padding: '14px', display: 'flex', justifyContent: 'center', overflowY: 'auto' }}>
      <div className="card" style={{ width: '100%', display: 'flex', flexDirection: 'column', height: '100%', padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: '14px 18px 0' }}>
        <div className="compose-header">
          <div className="from-selector">
            <span style={{ color: 'var(--neutral-body)' }}>From:</span>
            <select className="input-base" aria-label="From" value={fromMailboxId} onChange={(e) => switchIdentity(e.target.value)}>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.id === defaultAccountId ? 'Predeterminada · ' : ''}{account.name && account.name !== account.address ? `${account.name} <${account.address}>` : account.address}</option>)}
              {identities.filter((identity) => !accounts.some((account) => account.address === identity.address)).map((identity) => <option key={identity.address} value={identity.address}>{identity.display_name ? `${identity.display_name} <${identity.address}>` : identity.address}</option>)}
            </select>
            <span style={{ color: 'var(--neutral-body)' }}>Signature:</span>
            <select className="input-base" value={signatureId} onChange={(e) => {
                dirtyRef.current = true; setSignatureEdited(true);
              setSignatureId(e.target.value);
            }}>
              <option value="">Predeterminada</option>
              {signatures.map((signature) => (
                <option key={signature.id} value={signature.id}>{signature.name} · Firma: {signature.name}</option>
              ))}
            </select>
          </div>
        </div>
      <div className="compose-row">
        <RecipientChips label="To" value={to} placeholder="Enter recipients..." contacts={contacts} onChange={setTo} onDirty={() => { dirtyRef.current = true; }} onContacts={() => setContactPickerTarget('to')} />
        <button type="button" className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 8px' }} onClick={() => setShowCc((value) => !value)}>Cc</button>
        <button type="button" className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 8px' }} onClick={() => setShowBcc((value) => !value)}>Bcc</button>
      </div>
      {showCc && (
        <div className="compose-row">
          <RecipientChips label="Cc" value={cc} contacts={contacts} onChange={setCc} onDirty={() => { dirtyRef.current = true; }} onContacts={() => setContactPickerTarget('cc')} />
        </div>
      )}
      {showBcc && (
        <div className="compose-row">
          <RecipientChips label="Bcc" value={bcc} contacts={contacts} onChange={setBcc} onDirty={() => { dirtyRef.current = true; }} onContacts={() => setContactPickerTarget('bcc')} />
        </div>
      )}
      <div className="compose-row" style={{ paddingBottom: 10 }}>
        <input className="subject-input" placeholder="Add a subject" value={subject} onChange={(event) => {
          dirtyRef.current = true;
          setSubject(event.target.value);
        }} style={{ fontSize: '1.15rem', padding: '6px 8px' }} />
      </div>
    </div>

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

    { (persistedAttachments.length > 0 || pendingAttachments.length > 0) && (
      <div style={{ padding: '10px 18px', display: 'flex', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid var(--neutral-border)' }}>
        {persistedAttachments.map((a) => (
          <span key={a.id} className="security-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {a.name} · {formatAttachmentSize(a.size)}
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: 0, fontSize: 12 }}
              onClick={async () => {
                if (!selectedAccount || !draftId) return;
                await webmailClient.deleteDraftAttachment(selectedAccount.mailboxId ?? selectedAccount.id, draftId, a.id).catch(() => undefined);
                setPersistedAttachments((prev) => prev.filter((p) => p.id !== a.id));
              }}
              title="Remove attachment"
            >
              ×
            </button>
          </span>
        ))}

        {pendingAttachments.map((file, index) => (
          <span key={`${file.name}-${index}`} className="security-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {file.name} · {formatAttachmentSize(file.size)}
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: 0, fontSize: 12 }}
              onClick={() => {
                pendingAttachmentsRef.current = pendingAttachmentsRef.current.filter((_, i) => i !== index);
                setPendingAttachments((prev) => prev.filter((_, i) => i !== index));
              }}
              title="Remove pending attachment"
            >
              ×
            </button>
          </span>
        ))}
      </div>
    )}
    {uploadError && (
      <div style={{ padding: '8px 18px', color: 'var(--accent-ruby)' }}>
        Attachment upload failed: {uploadError}
      </div>
    )}

      <div style={{ background: '#f8fafc', borderTop: '1px solid var(--neutral-border)', borderBottom: '1px solid var(--neutral-border)', padding: '7px 14px', display: 'flex', gap: 8, alignItems: 'center', overflowX: 'auto' }}>
        <button type="button" className="wm-tool-btn" aria-pressed={plainMode} onClick={() => { setEditorHtml(textToHtml(htmlToText(currentHtml()))); setPlainMode((value) => !value); dirtyRef.current = true; }}>{plainMode ? t('compose.richText') : t('compose.plainText')}</button>
        <button type="button" className="wm-tool-btn" title="Bold" onMouseDown={toolbarMouseDown('bold')}>
          <img src="/images/icons/webmail/bold.png" alt="Bold" />
        </button>
        <button type="button" className="wm-tool-btn" title="Italic" onMouseDown={toggleItalic}>
          <img src="/images/icons/webmail/italic.png" alt="Italic" />
        </button>
        <button type="button" className="wm-tool-btn" title="Underline" onMouseDown={toolbarMouseDown('underline')}>
          <img src="/images/icons/webmail/underline.png" alt="Underline" />
        </button>
        <button type="button" className="wm-tool-btn" title="Bulleted list" onMouseDown={toolbarMouseDown('insertUnorderedList')}>
          <img src="/images/icons/webmail/unordered-list.png" alt="Bulleted list" />
        </button>
        <button type="button" className="wm-tool-btn" title="Numbered list" onMouseDown={toolbarMouseDown('insertOrderedList')}>
          <img src="/images/icons/webmail/ordered-list.png" alt="Numbered list" />
        </button>
        <button type="button" className="wm-tool-btn" title="Link" onMouseDown={(event) => {
          event.preventDefault();
          setLinkUrl('https://');
          setLinkDialogOpen(true);
        }}>
          <img src="/images/icons/webmail/link.png" alt="Link" />
        </button>
        <button type="button" className="wm-tool-btn" title="Attach file" onMouseDown={(event) => {
          event.preventDefault();
          fileInputRef.current?.click();
        }}>
          <img src="/images/icons/webmail/attach-file.png" alt="Attach file" />
        </button>
        <button type="button" className="wm-tool-btn" title="Insert image" onMouseDown={(event) => {
          event.preventDefault();
          imageInputRef.current?.click();
        }}>
          <img src="/images/icons/webmail/insert-image.png" alt="Insert image" />
        </button>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          queueAttachments(files);
          e.currentTarget.value = '';
          setUploadError(null);
        }}
      />
      <input ref={imageInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => command('insertImage', String(reader.result));
        reader.readAsDataURL(file);
      }} />
      <div
        ref={editorWrapRef}
        style={{ position: 'relative', padding: 0, border: 'none', outline: 'none', overflowY: 'auto', flex: 1, background: 'transparent' }}
      >
        <div
          ref={bodyRef}
          className="compose-body"
          contentEditable={!plainMode}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          data-placeholder="Type your message here..."
          onInput={() => { dirtyRef.current = true; setSignatureEdited(true); setBodyHtml(currentHtml()); }}
          onMouseUp={() => selectImageFromSelection()}
          onKeyUp={() => selectImageFromSelection()}
          onContextMenu={(e) => {
            const anchorEl = e.target instanceof Element ? e.target : null;
            const img = anchorEl?.closest?.('img') as HTMLImageElement | null;
            if (img) {
              e.preventDefault();
              const baseWidthPx = img.getBoundingClientRect().width;
              setContextMenu({ x: e.clientX, y: e.clientY, img, baseWidthPx });
              // Sync input default to current width.
              const currentAttr = img.getAttribute('width');
              if (currentAttr) {
                const curPx = Number.parseInt(currentAttr, 10);
                if (Number.isFinite(curPx) && baseWidthPx > 0) {
                  const pct = Math.round((curPx / baseWidthPx) * 100);
                  setImageWidthPercentInput(String(clampToPct(pct)));
                }
              } else {
                setImageWidthPercentInput('100');
              }
            }
          }}
          style={{ padding: 18, border: 'none', outline: 'none', background: 'transparent' }}
        />

        {contextMenu && (
          <div
            style={{
              position: 'fixed',
              left: contextMenu.x,
              // If menu would go below viewport, anchor it above the cursor.
              top: (() => {
                const estimatedHeight = 220;
                const pad = 8;
                const maxTop = window.innerHeight - estimatedHeight - pad;
                return Math.min(contextMenu.y, maxTop);
              })(),
              background: 'white',
              border: '1px solid #ccc',
              padding: '10px',
              zIndex: 1000,
              boxShadow: '0 2px 5px rgba(0,0,0,0.2)',
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div style={{ marginBottom: 5 }}><strong>Resize Image</strong></div>
            <button onClick={() => applyContextMenuWidth(25)}>25%</button>
            <button onClick={() => applyContextMenuWidth(50)}>50%</button>
            <button onClick={() => applyContextMenuWidth(100)}>100%</button>
            <button onClick={() => {
              // Auto: clear explicit width attribute so browser/email renderer can use intrinsic size.
              contextMenu.img.removeAttribute('width');
              contextMenu.img.style.width = 'auto';
              setContextMenu(null);
              setImageWidthPercentError(null);
              commitBodyHtml();
            }}>Auto</button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 8 }}>
              <label style={{ fontSize: 12, color: '#475569' }}>Custom %:</label>
              <input
                value={imageWidthPercentInput}
                onChange={(e) => {
                  const v = e.target.value;
                  // Allow empty while editing.
                  if (v === '') {
                    setImageWidthPercentInput(v);
                    setImageWidthPercentError(null);
                    return;
                  }
                  const n = Number.parseFloat(v);
                  if (!Number.isFinite(n)) {
                    setImageWidthPercentInput(v);
                    setImageWidthPercentError('Enter a number between 1 and 100.');
                    return;
                  }
                  if (n < 1 || n > 100) {
                    setImageWidthPercentError('Enter a number between 1 and 100.');
                  } else {
                    setImageWidthPercentError(null);
                  }
                  setImageWidthPercentInput(v);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  const n = Number.parseFloat(imageWidthPercentInput);
                  if (!Number.isFinite(n) || n < 1 || n > 100) {
                    setImageWidthPercentError('Enter a number between 1 and 100.');
                    return;
                  }
                  applyContextMenuWidth(n);
                }}
                style={{ width: 80, fontSize: 12, padding: '4px 6px', border: '1px solid #CBD5E1', borderRadius: 4 }}
              />
              <button
                onClick={() => {
                  const n = Number.parseFloat(imageWidthPercentInput);
                  if (!Number.isFinite(n) || n < 1 || n > 100) {
                    setImageWidthPercentError('Enter a number between 1 and 100.');
                    return;
                  }
                  applyContextMenuWidth(n);
                }}
                style={{ fontSize: 12 }}
              >
                Apply
              </button>
            </div>

            {imageWidthPercentError && (
              <div style={{ color: '#b91c1c', fontSize: 12, marginBottom: 6 }}>{imageWidthPercentError}</div>
            )}

            <button onClick={() => { setContextMenu(null); setImageWidthPercentError(null); }} style={{ marginLeft: 5 }}>Close</button>
          </div>
        )}

        {selectedImageBox && selectedImageElRef.current && (
          <div
            style={{
              position: 'absolute',
              left: selectedImageBox.left,
              top: selectedImageBox.top,
              width: selectedImageBox.width,
              height: selectedImageBox.height,
              boxSizing: 'border-box',
              border: '2px solid #94a3b8',
              pointerEvents: 'none',
              borderRadius: 4,
              background: 'rgba(148,163,184,0.08)',
            }}
          >
            <div
              onMouseDown={beginResize}
              style={{
                position: 'absolute',
                right: -6,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 12,
                height: 30,
                background: '#0f172a',
                borderRadius: 6,
                cursor: 'ew-resize',
                pointerEvents: 'auto',
              }}
              title="Resize image"
            />
          </div>
        )}
      </div>
      <div style={{ padding: '10px 18px', background: 'var(--surface-canvas)', borderTop: '1px solid var(--neutral-border)', fontSize: 13, color: 'var(--neutral-body)' }}>Status: {status}. Autosaves every 30 seconds.</div>
      <ConfirmDialog open={linkDialogOpen} title="Insert link" message="Enter the link URL."
        input={{ label: 'Link URL', initialValue: linkUrl }} confirmLabel="Insert"
        onConfirm={(value) => { if (value) command('createLink', value); setLinkDialogOpen(false); }}
        onCancel={() => setLinkDialogOpen(false)} />
      <ConfirmDialog open={discardOpen} title="Discard draft?" message="This draft will be permanently discarded."
        confirmLabel="Discard" tone="danger" onConfirm={() => { setDiscardOpen(false); void handleDiscard(); }} onCancel={() => setDiscardOpen(false)} />
    </div></div>
  </div>;
};

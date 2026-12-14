import { useEffect, useState } from "react";
import type { EmailAttachment, EmailMessage } from "../../types";
import { webmailClient } from "../WebmailApiClient";
import { useI18n } from "../../i18n";
import { isPreviewableAttachment } from "./attachmentTypes";

export function AttachmentViewer({ message, attachment, onClose, onSelect }: {
  message: EmailMessage;
  attachment: EmailAttachment;
  onClose: () => void;
  onSelect: (attachment: EmailAttachment) => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const { t } = useI18n();
  const previewable = isPreviewableAttachment(attachment);
  const previewAttachments = message.attachments.filter(isPreviewableAttachment);
  const index = previewAttachments.findIndex((item) => item.id === attachment.id);

  useEffect(() => {
    if (!previewable) return;
    let disposed = false;
    let objectUrl: string | null = null;
    const path = attachment.blobId || `/api/v1/messages/${message.id}/attachments/${attachment.id}`;
    void webmailClient.fetchAttachmentBlob(path).then((blob) => {
      if (disposed) return;
      objectUrl = URL.createObjectURL(blob);
      setBlobUrl(objectUrl);
    }).catch(() => { if (!disposed) setError(true); });
    return () => { disposed = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [attachment, message.id, previewable]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft" && index > 0) onSelect(previewAttachments[index - 1]);
      if (event.key === "ArrowRight" && index >= 0 && index < previewAttachments.length - 1) onSelect(previewAttachments[index + 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onClose, onSelect, previewAttachments]);

  return <div className="wm-attachment-overlay" role="dialog" aria-modal="true" aria-label={attachment.name}>
    <header><strong>{attachment.name}</strong><button type="button" onClick={onClose} aria-label={t("mail.attachmentClose")}>×</button></header>
    <nav aria-label={t("mail.attachmentNavigation")}>
      <button type="button" disabled={index <= 0} onClick={() => onSelect(previewAttachments[index - 1])}>{t("mail.attachmentPrevious")}</button>
      <span>{index + 1} / {previewAttachments.length}</span>
      <button type="button" disabled={index < 0 || index >= previewAttachments.length - 1} onClick={() => onSelect(previewAttachments[index + 1])}>{t("mail.attachmentNext")}</button>
      {attachment.contentType.toLowerCase().startsWith("image/") && <button type="button" onClick={() => setZoom((value) => value >= 2.5 ? 1 : value + 0.25)}>Zoom {Math.round(zoom * 100)}%</button>}
    </nav>
    {error ? <p role="alert">{t("mail.attachmentError")}</p> : !previewable ? <button type="button" onClick={() => void webmailClient.downloadAttachment(attachment.blobId || `/api/v1/messages/${message.id}/attachments/${attachment.id}`, attachment.name)}>{t("mail.download")}</button> : !blobUrl ? <p role="status">{t("mail.attachmentLoading")}</p> : attachment.contentType.toLowerCase() === "application/pdf" ? <iframe title={attachment.name} sandbox="allow-same-origin" src={blobUrl} /> : <img src={blobUrl} alt={attachment.name} style={{ transform: `scale(${zoom})` }} />}
  </div>;
}

import { useState } from "react";
import { ArrowLeft, Download, Eye, FileImage, FileText, Forward, Reply, ReplyAll } from "lucide-react";
import type { EmailMessage } from "../../types";
import { SanitizedMessageBody } from "../SanitizedMessageBody";
import { webmailClient } from "../WebmailApiClient";
import { buildBodyFallbackHtml, hydrateMessageDetail } from "./helpers";
import { AttachmentViewer } from "./AttachmentViewer";
import { isPreviewableAttachment } from "./attachmentTypes";
import { useI18n } from "../../i18n";

export interface ReadingPaneProps {
  displayedMessage: EmailMessage | null;
  isLoadingDetail: boolean;
  onReplyMessage: (message: EmailMessage) => void;
  onReplyAllMessage: (message: EmailMessage) => void;
  onForwardMessage: (message: EmailMessage) => void;
  onMobileBack: () => void;
  canWrite: boolean;
}

function initials(name: string, email: string) {
  return (name || email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function formatMessageTime(value: string, language: "en" | "es") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(date);
}

export function ReadingPane({
  displayedMessage,
  isLoadingDetail,
  onReplyMessage,
  onReplyAllMessage,
  onForwardMessage,
  onMobileBack,
  canWrite,
}: ReadingPaneProps) {
  const { t, language } = useI18n();
  const [viewerAttachmentId, setViewerAttachmentId] = useState<string | null>(null);
  const viewerAttachment = displayedMessage?.attachments.find((attachment) => attachment.id === viewerAttachmentId) ?? null;

  if (!displayedMessage) {
    return <main id="wm-print-email" className="reading-col !min-w-0 !flex-1 !overflow-y-auto !bg-light-surface dark:!bg-dark-surface !p-gutter-lg" aria-label={t("mail.readingPane")}>
      <div className="flex h-full items-center justify-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.selectMessage")}</div>
    </main>;
  }

  const reply = async (action: (message: EmailMessage) => void) => action(await hydrateMessageDetail(displayedMessage));
  const checks = displayedMessage.securityChecks;
  const hasCheck = (key: "spfPass" | "dkimPass" | "dmarcPass") => typeof checks?.[key] === "boolean";
  const recipients = [
    displayedMessage.to.length ? `${t("mail.to")} ${displayedMessage.to.map((item) => item.email).join(", ")}` : "",
    displayedMessage.cc?.length ? `${t("mail.cc")} ${displayedMessage.cc.map((item) => item.email).join(", ")}` : "",
    displayedMessage.bcc?.length ? `${t("mail.bcc")} ${displayedMessage.bcc.map((item) => item.email).join(", ")}` : "",
  ].filter(Boolean);

  return (
    <main id="wm-print-email" className="reading-col !min-w-0 !flex-1 !overflow-y-auto !bg-light-surface dark:!bg-dark-surface !p-gutter-md md:!p-gutter-lg" aria-label={t("mail.readingPane")}>
      <header className="mb-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-lg">
        <div className="mb-gutter-md flex items-center justify-between gap-gutter-md">
          <button type="button" className="wm-mobile-back inline-flex items-center gap-gutter-xs rounded px-gutter-sm py-gutter-xs text-body-md text-light-on-surface dark:text-dark-on-surface" onClick={onMobileBack}>
            <ArrowLeft aria-hidden="true" size={18} />{t("mail.backToMessages")}
          </button>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-gutter-xs">
            <button type="button" className="inline-flex min-h-9 items-center gap-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm text-label-md text-light-on-surface dark:text-dark-on-surface disabled:cursor-not-allowed disabled:opacity-50" disabled={!canWrite} onClick={() => void reply(onReplyMessage)}>
              <Reply size={16} aria-hidden="true" />{t("mail.reply")}
            </button>
            <button type="button" className="inline-flex min-h-9 items-center gap-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm text-label-md text-light-on-surface dark:text-dark-on-surface disabled:cursor-not-allowed disabled:opacity-50" disabled={!canWrite} onClick={() => void reply(onReplyAllMessage)}>
              <ReplyAll size={16} aria-hidden="true" />{t("mail.replyAll")}
            </button>
            <button type="button" className="inline-flex min-h-9 items-center gap-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm text-label-md text-light-on-surface dark:text-dark-on-surface disabled:cursor-not-allowed disabled:opacity-50" disabled={!canWrite} onClick={() => void reply(onForwardMessage)}>
              <Forward size={16} aria-hidden="true" />{t("mail.forward")}
            </button>
          </div>
        </div>

        <h1 className="!m-0 !mb-gutter-md !font-headline !text-headline-lg !font-semibold !tracking-normal !text-light-primary dark:!text-dark-primary">{displayedMessage.subject || t("mail.noSubject")}</h1>
        <div className="flex min-w-0 items-start gap-gutter-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-label text-label-md text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">
            {initials(displayedMessage.from.name, displayedMessage.from.email)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-gutter-xs gap-y-0 text-title-sm text-light-on-surface dark:text-dark-on-surface">
              <strong>{displayedMessage.from.name || displayedMessage.from.email}</strong>
              {displayedMessage.from.name && <span className="break-all text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">&lt;{displayedMessage.from.email}&gt;</span>}
            </div>
            {recipients.map((recipient) => <p key={recipient} className="break-words text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{recipient}</p>)}
          </div>
          <time className="shrink-0 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant" dateTime={displayedMessage.receivedAt}>{formatMessageTime(displayedMessage.receivedAt, language)}</time>
        </div>

        {(hasCheck("spfPass") || hasCheck("dkimPass") || hasCheck("dmarcPass")) && (
          <div className="mt-gutter-md flex flex-wrap gap-gutter-xs" aria-label={t("mail.authenticationResults")}>
            {hasCheck("spfPass") && <span className={`rounded-full px-gutter-sm py-gutter-xs text-label-sm ${checks?.spfPass === true ? "bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container" : "bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container"}`}>SPF: {checks?.spfPass === true ? t("mail.pass") : t("mail.fail")}</span>}
            {hasCheck("dkimPass") && <span className={`rounded-full px-gutter-sm py-gutter-xs text-label-sm ${checks?.dkimPass === true ? "bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container" : "bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container"}`}>DKIM: {checks?.dkimPass === true ? t("mail.pass") : t("mail.fail")}</span>}
            {hasCheck("dmarcPass") && <span className={`rounded-full px-gutter-sm py-gutter-xs text-label-sm ${checks?.dmarcPass === true ? "bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container" : "bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container"}`}>DMARC: {checks?.dmarcPass === true ? t("mail.pass") : t("mail.fail")}</span>}
          </div>
        )}
      </header>

      {displayedMessage.attachments.length > 0 && (
        <section className="mb-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-lg" aria-label={t("mail.attachmentsCount", { count: displayedMessage.attachments.length })}>
          <h2 className="!mb-gutter-sm !text-title-sm !font-semibold !text-light-on-surface dark:!text-dark-on-surface">{t("mail.attachmentsCount", { count: displayedMessage.attachments.length })}</h2>
          <ul className="grid grid-cols-1 gap-gutter-sm sm:grid-cols-2">
            {displayedMessage.attachments.map((attachment) => {
              const previewable = isPreviewableAttachment(attachment);
              const Icon = attachment.contentType.toLowerCase().startsWith("image/") ? FileImage : FileText;
              const path = attachment.blobId || `/api/v1/messages/${displayedMessage.id}/attachments/${attachment.id}`;
              return <li key={attachment.id} className="flex min-w-0 items-center gap-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm">
                <Icon aria-hidden="true" size={20} className="shrink-0 text-light-primary dark:text-dark-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body-sm font-semibold text-light-on-surface dark:text-dark-on-surface" title={attachment.name}>{attachment.name}</p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{(attachment.size / 1024).toFixed(0)} KB · {attachment.contentType}</p>
                </div>
                {previewable ? <button type="button" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-light-primary hover:bg-light-surface-container dark:text-dark-primary dark:hover:bg-dark-surface-container" aria-label={`${t("mail.preview")} ${attachment.name}`} onClick={() => setViewerAttachmentId(attachment.id)}><Eye size={18} /></button>
                  : <button type="button" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-light-primary hover:bg-light-surface-container dark:text-dark-primary dark:hover:bg-dark-surface-container" aria-label={`${t("mail.download")} ${attachment.name}`} onClick={() => void webmailClient.downloadAttachment(path, attachment.name)}><Download size={18} /></button>}
              </li>;
            })}
          </ul>
        </section>
      )}

      {isLoadingDetail ? <div className="py-gutter-lg text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-live="polite">{t("mail.loadingMessage")}</div>
        : displayedMessage.bodyHtml ? <div className="reading-body !min-w-0 !bg-transparent"><SanitizedMessageBody key={displayedMessage.id} htmlContent={displayedMessage.bodyHtml} /></div>
          : <div className="reading-body !min-w-0 !bg-transparent" dangerouslySetInnerHTML={{ __html: buildBodyFallbackHtml(displayedMessage.bodyText) }} />}

      {viewerAttachment && <AttachmentViewer message={displayedMessage} attachment={viewerAttachment} onClose={() => setViewerAttachmentId(null)} onSelect={(next) => setViewerAttachmentId(next.id)} />}
    </main>
  );
}

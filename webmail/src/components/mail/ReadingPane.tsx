import type { EmailMessage } from "../../types";
import { SanitizedMessageBody } from "../SanitizedMessageBody";
import { webmailClient } from "../WebmailApiClient";
import { buildBodyFallbackHtml, hydrateMessageDetail } from "./helpers";

export interface ReadingPaneProps {
  displayedMessage: EmailMessage | null;
  isLoadingDetail: boolean;
  onReplyMessage: (message: EmailMessage) => void;
  onForwardMessage: (message: EmailMessage) => void;
}

export function ReadingPane({
  displayedMessage,
  isLoadingDetail,
  onReplyMessage,
  onForwardMessage,
}: ReadingPaneProps) {
  return (
    <main id="wm-print-email" className="reading-col" aria-label="Reading Pane">
      {" "}
      {displayedMessage ? (
        <>
          <div className="reading-header" style={{ paddingBottom: "14px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <h1 className="reading-title" style={{ marginBottom: "10px" }}>
                {displayedMessage.subject}
              </h1>
              <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: "6px 12px", fontSize: "13px" }}
                  onClick={() => {
                    void (async () => {
                      const full = await hydrateMessageDetail(displayedMessage);
                      onReplyMessage(full);
                    })();
                  }}
                >
                  Reply
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: "6px 12px", fontSize: "13px" }}
                  onClick={() => {
                    void (async () => {
                      const full = await hydrateMessageDetail(displayedMessage);
                      onForwardMessage(full);
                    })();
                  }}
                >
                  Forward
                </button>
              </div>
            </div>

            <div className="sender-card">
              <div className="sender-details">
                <div className="sender-avatar">
                  {(displayedMessage.from.name || displayedMessage.from.email)
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .substring(0, 2)
                    .toUpperCase()}
                </div>
                <div>
                  <div
                    style={{
                      fontWeight: 600,
                      color: "var(--deep-navy)",
                      fontSize: "15px",
                      display: "flex",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "6px",
                    }}
                  >
                    {displayedMessage.from.name} &lt;
                    {displayedMessage.from.email}&gt;
                    {displayedMessage.securityChecks?.spfPass &&
                      displayedMessage.securityChecks?.dkimPass && (
                        <span
                          className="security-badge"
                          title="Verified SPF and DKIM signatures"
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                          >
                            <polyline points="20 6 9 17 4 12"></polyline>
                          </svg>
                          SPF & DKIM Valid
                        </span>
                      )}
                  </div>
                  <div
                    style={{
                      fontSize: "13px",
                      color: "var(--neutral-body)",
                    }}
                  >
                    To: {displayedMessage.to.map((t) => t.email).join(", ")}
                  </div>
                  {displayedMessage.cc && displayedMessage.cc.length > 0 && (
                    <div
                      style={{
                        fontSize: "13px",
                        color: "var(--neutral-body)",
                      }}
                    >
                      Cc: {displayedMessage.cc.map((t) => t.email).join(", ")}
                    </div>
                  )}
                  {displayedMessage.bcc && displayedMessage.bcc.length > 0 && (
                    <div
                      style={{
                        fontSize: "13px",
                        color: "var(--neutral-body)",
                      }}
                    >
                      Bcc: {displayedMessage.bcc.map((t) => t.email).join(", ")}
                    </div>
                  )}
                </div>
              </div>

              <div
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "13px",
                  color: "var(--neutral-body)",
                }}
              >
                {displayedMessage.receivedAt}
              </div>
            </div>
          </div>

          {/* Attachments Section (top) */}
          {displayedMessage.attachments.length > 0 && (
            <div
              style={{
                marginBottom: "24px",
                paddingBottom: "20px",
                borderBottom: "1px solid var(--neutral-border)",
              }}
            >
              <div
                style={{
                  fontWeight: 500,
                  fontSize: "14px",
                  color: "var(--deep-navy)",
                  marginBottom: "12px",
                }}
              >
                Attachments ({displayedMessage.attachments.length} file
                {displayedMessage.attachments.length > 1 ? "s" : ""})
              </div>
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                {displayedMessage.attachments.map((att) => (
                  <div
                    key={att.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 16px",
                      border: "1px solid var(--neutral-border)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface-canvas)",
                    }}
                  >
                    <img
                      src="/images/icons/webmail/attach-file.png"
                      alt=""
                      style={{ width: "18px", opacity: 0.7 }}
                    />
                    <div>
                      <div
                        style={{
                          fontSize: "14px",
                          fontWeight: 500,
                          color: "var(--deep-navy)",
                        }}
                      >
                        {att.name}
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "var(--neutral-body)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        {(att.size / 1024).toFixed(0)} KB · {att.contentType}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{
                        padding: "4px 10px",
                        fontSize: "12px",
                        marginLeft: "12px",
                      }}
                      onClick={() => {
                        // Backend provides attachment download URL as `blobId`.
                        // Use it directly; it already includes the correct /api/v1/messages/.../attachments/... route.
                        const downloadPath = att.blobId
                          ? att.blobId
                          : `/api/v1/messages/${displayedMessage.id}/attachments/${att.id}`;

                        // Use in-app fetch download so the browser never navigates to the API URL.
                        // (Also avoids exposing the API URL in address bar.)
                        void webmailClient.downloadAttachment(
                          downloadPath,
                          att.name,
                        );
                        return;
                      }}
                    >
                      Download
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sanitized Message Body */}
          {isLoadingDetail ? (
            <div className="reading-body">Loading message content…</div>
          ) : displayedMessage.bodyHtml ? (
            <div className="reading-body">
              <SanitizedMessageBody htmlContent={displayedMessage.bodyHtml} />
            </div>
          ) : (
            <div
              className="reading-body"
              dangerouslySetInnerHTML={{
                __html: buildBodyFallbackHtml(displayedMessage.bodyText),
              }}
            />
          )}
        </>
      ) : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: "100%",
            color: "var(--neutral-body)",
          }}
        >
          Select a message to view its contents
        </div>
      )}
    </main>
  );
}

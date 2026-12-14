import type { EmailMessage } from "../../types";
import { useI18n } from "../../i18n";
import { MailCheck, MoveRight } from "lucide-react";

export interface InboxToolbarProps {
  onComposeClick: () => void;
  onRefreshMessages: () => Promise<void>;
  onOpenRulesClick: () => void;
  canWriteCurrentMailbox: boolean;
  selectedIds: string[];
  displayedMessage: EmailMessage | null;
  onArchiveSelected: (messageId: string) => void;
  onJunkSelected: (messageId: string) => void;
  onMoveDisplayed: () => void;
  onMarkDisplayedRead: (messageId: string, isRead: boolean) => void;
  onRequestDelete: () => void;
  openFlagMenu: (messageIds: string[], x?: number, y?: number) => void;
  handlePrint: () => void;
}

export function InboxToolbar({
  onComposeClick,
  onRefreshMessages,
  onOpenRulesClick,
  canWriteCurrentMailbox,
  selectedIds,
  displayedMessage,
  onArchiveSelected,
  onJunkSelected,
  onMoveDisplayed,
  onMarkDisplayedRead,
  onRequestDelete,
  openFlagMenu,
  handlePrint,
}: InboxToolbarProps) {
  const { t } = useI18n();
  return (
    <div className="wm-ribbon">
      <div className="wm-ribbon-group">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canWriteCurrentMailbox}
          style={{ padding: "6px 14px", fontSize: "14px" }}
          onClick={onComposeClick}
        >
          <img
            src="/images/icons/webmail/compose-pencil.png"
            alt=""
            style={{ width: "14px", filter: "brightness(0) invert(1)" }}
          />
          {t("nav.newMessage")}
        </button>
      </div>
      <div className="wm-ribbon-group">
        <button
          type="button"
          className="wm-tool-btn"
          title={t("mail.refresh")}
          aria-label={t("mail.refresh")}
          onClick={onRefreshMessages}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 0 1-9 9" />
            <path d="M3 12a9 9 0 0 1 9-9" />
            <polyline points="21 3 21 12 12 12" />
            <polyline points="3 21 3 12 12 12" />
          </svg>
        </button>
        <button
          type="button"
          className="wm-tool-btn"
          disabled={!canWriteCurrentMailbox}
          title={t("mail.delete")}
          aria-label={t("mail.delete")}
          onClick={() => {
            onRequestDelete();
          }}
        >
          <img src="/images/icons/webmail/trash.png" alt="" />
        </button>
        <button
          type="button"
          className="wm-tool-btn"
          disabled={!canWriteCurrentMailbox}
          title={t("mail.archive")}
          aria-label={t("mail.archive")}
          onClick={() =>
            displayedMessage && onArchiveSelected(displayedMessage.id)
          }
        >
          <img src="/images/icons/webmail/archive.png" alt="Archive" />
        </button>
        <button
          type="button"
          className="wm-tool-btn wm-tool-btn-labeled"
          disabled={!canWriteCurrentMailbox || !displayedMessage}
          title={t("mail.moveToFolder")}
          aria-label={t("mail.moveToFolder")}
          onClick={onMoveDisplayed}
        >
          <MoveRight aria-hidden="true" size={18} />
          {t("mail.moveToFolder")}
        </button>
        <button
          type="button"
          className="wm-tool-btn wm-tool-btn-labeled"
          disabled={!canWriteCurrentMailbox || !displayedMessage}
          title={displayedMessage?.isUnread ? t("mail.markRead") : t("mail.markUnread")}
          aria-label={displayedMessage?.isUnread ? t("mail.markRead") : t("mail.markUnread")}
          onClick={() => displayedMessage && onMarkDisplayedRead(displayedMessage.id, displayedMessage.isUnread)}
        >
          <MailCheck aria-hidden="true" size={18} />
          {displayedMessage?.isUnread ? t("mail.markRead") : t("mail.markUnread")}
        </button>
        <button
          type="button"
          className="wm-tool-btn"
          disabled={!canWriteCurrentMailbox}
          title={t("mail.junk")}
          aria-label={t("mail.junk")}
          onClick={() =>
            displayedMessage && onJunkSelected(displayedMessage.id)
          }
        >
          <img src="/images/icons/webmail/security.png" alt="Junk" />
        </button>
        <button
          type="button"
          className="wm-tool-btn"
          disabled={!canWriteCurrentMailbox}
          title={t("mail.flag")}
          aria-label={t("mail.flag")}
          onClick={(event) => {
            event.stopPropagation();
            const rect = event.currentTarget.getBoundingClientRect();
            const ids =
              selectedIds.length > 0
                ? selectedIds
                : displayedMessage
                  ? [displayedMessage.id]
                  : [];
            openFlagMenu(ids, rect.left, rect.bottom + 6);
          }}
        >
          <img src="/images/icons/webmail/flag.png" alt="" />
        </button>
      </div>
      <div className="wm-ribbon-group">
        <button
          type="button"
          className="wm-tool-btn"
          title={t("mail.print")}
          aria-label={t("mail.print")}
          onClick={handlePrint}
        >
          <img src="/images/icons/webmail/print.png" alt="" />
        </button>
        <button
          type="button"
          className="wm-tool-btn"
          title={t("mail.filterRules")}
          aria-label={t("mail.filterRules")}
          onClick={onOpenRulesClick}
        >
          <img src="/images/icons/webmail/settings.png" alt="" />
        </button>
      </div>
    </div>
  );
}

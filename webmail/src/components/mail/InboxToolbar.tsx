import type { EmailMessage } from "../../types";

export interface InboxToolbarProps {
  onComposeClick: () => void;
  onRefreshMessages: () => Promise<void>;
  onOpenRulesClick: () => void;
  canWriteCurrentMailbox: boolean;
  selectedIds: string[];
  displayedMessage: EmailMessage | null;
  handleBulkDelete: (permanent: boolean) => void;
  onDeleteMessage: (messageId: string) => void;
  onArchiveSelected: (messageId: string) => void;
  onJunkSelected: (messageId: string) => void;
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
  handleBulkDelete,
  onDeleteMessage,
  onArchiveSelected,
  onJunkSelected,
  openFlagMenu,
  handlePrint,
}: InboxToolbarProps) {
  return (
    <div className="wm-ribbon">
      <div className="wm-ribbon-group">
        <button
          type="button"
          className="btn btn-primary"
          style={{ padding: "6px 14px", fontSize: "14px" }}
          onClick={onComposeClick}
        >
          <img
            src="/images/icons/webmail/compose-pencil.png"
            alt=""
            style={{ width: "14px", filter: "brightness(0) invert(1)" }}
          />
          New Message
        </button>
      </div>
      <div className="wm-ribbon-group">
        <button
          type="button"
          className="wm-tool-btn"
          title="Refresh"
          aria-label="Refresh"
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
          title="Delete"
          aria-label="Delete"
          onClick={() => {
            if (selectedIds.length > 0) {
              void handleBulkDelete(false);
              return;
            }
            if (displayedMessage) onDeleteMessage(displayedMessage.id);
          }}
        >
          <img src="/images/icons/webmail/trash.png" alt="Delete" />
        </button>
        <button
          type="button"
          className="wm-tool-btn"
          disabled={!canWriteCurrentMailbox}
          title="Archive"
          aria-label="Archive"
          onClick={() =>
            displayedMessage && onArchiveSelected(displayedMessage.id)
          }
        >
          <img src="/images/icons/webmail/archive.png" alt="Archive" />
        </button>
        <button
          type="button"
          className="wm-tool-btn"
          disabled={!canWriteCurrentMailbox}
          title="Mark as Junk"
          aria-label="Junk"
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
          title="Flag"
          aria-label="Flag"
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
          title="Print"
          aria-label="Print"
          onClick={handlePrint}
        >
          <img src="/images/icons/webmail/print.png" alt="" />
        </button>
        <button
          type="button"
          className="wm-tool-btn"
          title="Filter Rules"
          aria-label="Filter Rules"
          onClick={onOpenRulesClick}
        >
          <img src="/images/icons/webmail/settings.png" alt="" />
        </button>
      </div>
    </div>
  );
}

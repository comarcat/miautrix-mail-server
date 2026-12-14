import React from "react";
import { Paperclip } from "lucide-react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { EmailMessage, Mailbox, SharedMailboxGroup } from "../../types";
import { useI18n } from "../../i18n";
import { clampSnippet, formatInboxTimestamp, hydrateMessageDetail, type MessageDateGroup } from "./helpers";
import { useInboxSelection } from "./useInboxSelection";

const flagClasses = {
  red: "bg-light-flag-red dark:bg-dark-flag-red",
  blue: "bg-light-flag-blue dark:bg-dark-flag-blue",
  green: "bg-light-flag-green dark:bg-dark-flag-green",
  orange: "bg-light-flag-orange dark:bg-dark-flag-orange",
  purple: "bg-purple-600 dark:bg-purple-400",
} as const;

export interface InboxContextMenuState {
  x: number;
  y: number;
  messageId: string;
  isUnread: boolean;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const term = query.trim();
  if (!term) return <>{text}</>;
  const pieces = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return <>{pieces.map((piece, index) => piece.toLocaleLowerCase() === term.toLocaleLowerCase() ? <mark key={`${index}-${piece}`}>{piece}</mark> : piece)}</>;
}

export interface InboxMessageRowsProps {
  groupedMessages: MessageDateGroup[];
  filteredMessages: EmailMessage[];
  selectedIds: string[];
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  selectedMessageId: string;
  setSelectedMessageId: Dispatch<SetStateAction<string>>;
  setMobileReadingOpen: Dispatch<SetStateAction<boolean>>;
  setContextMenu: Dispatch<SetStateAction<InboxContextMenuState | null>>;
  longPressTimer: MutableRefObject<number | null>;
  suppressNextRowClick: MutableRefObject<boolean>;
  canWriteCurrentMailbox: boolean;
  mailboxes: Mailbox[];
  sharedMailboxGroups: SharedMailboxGroup[];
  onEditDraft: (message: EmailMessage) => void;
  onMarkRead: (messageId: string, isRead: boolean) => void;
  handleCheckboxClick: ReturnType<typeof useInboxSelection>["handleCheckboxClick"];
  searchQuery: string;
}

export function InboxMessageRows({
  groupedMessages,
  filteredMessages,
  selectedIds,
  setSelectedIds,
  selectedMessageId,
  setSelectedMessageId,
  setMobileReadingOpen,
  setContextMenu,
  longPressTimer,
  suppressNextRowClick,
  canWriteCurrentMailbox,
  mailboxes,
  sharedMailboxGroups,
  onEditDraft,
  onMarkRead,
  handleCheckboxClick,
  searchQuery,
}: InboxMessageRowsProps) {
  const { t, language } = useI18n();

  return <>
    {groupedMessages.map((group) => (
      <React.Fragment key={group.key || group.items[0]?.id}>
        {group.label && <div className="wm-date-group !border-b !border-light-outline-variant !bg-light-surface-container-low !px-gutter-md !py-gutter-sm !font-label !text-label-md !text-light-on-surface-variant dark:!border-dark-outline-variant dark:!bg-dark-surface-container-low dark:!text-dark-on-surface-variant">{group.label}</div>}
        {group.items.map((message) => {
          const selected = selectedIds.includes(message.id);
          return <div key={message.id} className={`msg-row flex items-start ${selected ? "selected" : ""}`}>
            <input type="checkbox" className="msg-select-box" checked={selected} onChange={() => { /* click handler updates selection */ }} onClick={(event) => handleCheckboxClick(filteredMessages.findIndex((item) => item.id === message.id), message.id, event)} aria-label={t("mail.selectMessageBySender", { sender: message.from.email })} />
            <div
              role="listitem"
              className={`msg-item !flex !min-h-[78px] !flex-col !gap-gutter-xs !border-b !border-light-outline-variant !px-gutter-md !py-gutter-md !font-body dark:!border-dark-outline-variant ${selectedMessageId === message.id ? "active !border-l-4 !border-l-light-secondary !bg-light-surface-container-highest dark:!border-l-dark-secondary dark:!bg-dark-surface-container-highest" : "!border-l-4 !border-l-transparent !bg-light-surface-container-lowest dark:!bg-dark-surface-container-lowest"} ${message.isUnread ? "unread" : ""}`}
              draggable={canWriteCurrentMailbox}
              onDragStart={(event) => {
                if (!canWriteCurrentMailbox) return;
                event.dataTransfer.setData("text/plain", message.id);
              }}
              onClick={() => {
                if (suppressNextRowClick.current) {
                  suppressNextRowClick.current = false;
                  return;
                }
                setSelectedMessageId(message.id);
                setMobileReadingOpen(true);
                const activeFolderRole = [...mailboxes, ...sharedMailboxGroups.flatMap((group) => group.folders)].find((folder) => folder.id === message.folderId)?.role;
                if (activeFolderRole === "drafts") {
                  void hydrateMessageDetail(message).then(onEditDraft);
                  return;
                }
                if (canWriteCurrentMailbox && message.isUnread) onMarkRead(message.id, true);
              }}
              onTouchStart={() => {
                if (!canWriteCurrentMailbox) return;
                longPressTimer.current = window.setTimeout(() => {
                  suppressNextRowClick.current = true;
                  setSelectedIds((ids) => ids.includes(message.id) ? ids : [...ids, message.id]);
                }, 450);
              }}
              onTouchEnd={() => { if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current); }}
              onTouchCancel={() => { if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current); }}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setSelectedMessageId(message.id);
                setContextMenu({ x: event.clientX, y: event.clientY, messageId: message.id, isUnread: message.isUnread });
              }}
            >
              <div className="msg-from !flex !items-center !justify-between !gap-gutter-sm !font-body !text-title-sm !text-light-on-surface dark:!text-dark-on-surface">
                <span className="wm-message-avatar" aria-hidden="true">{(message.from.name || message.from.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
                <span>
                  {message.isUnread && <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-light-secondary dark:bg-dark-secondary" aria-label={t("mail.unread")} />}
                  {message.flagColor && <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${flagClasses[message.flagColor]}`} title={`${t("mail.flag")}: ${t(`mail.flagColor.${message.flagColor}` as "mail.flagColor.red" | "mail.flagColor.blue" | "mail.flagColor.green" | "mail.flagColor.orange" | "mail.flagColor.purple")}`} />}
                  <span className="truncate">{message.from.name || message.from.email}</span>
                </span>
                <span className="msg-time">{formatInboxTimestamp(message.receivedAt, language)}</span>
              </div>
              <div className="msg-subj !flex !items-center !gap-gutter-xs !font-body !text-title-sm !font-semibold !text-light-on-surface dark:!text-dark-on-surface">
                <span><HighlightedText text={message.subject} query={searchQuery} /></span>
                {message.hasAttachments && <Paperclip aria-label={t("mail.hasAttachment")} size={14} />}
              </div>
              {message.snippet && <div className="msg-snippet !font-body !text-body-sm !text-light-on-surface-variant dark:!text-dark-on-surface-variant"><HighlightedText text={clampSnippet(message.snippet, 100)} query={searchQuery} /></div>}
            </div>
          </div>;
        })}
      </React.Fragment>
    ))}
  </>;
}

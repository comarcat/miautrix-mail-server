import React from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { EmailMessage, Mailbox, SharedMailboxGroup } from "../../types";
import { useI18n } from "../../i18n";
import { clampSnippet, formatInboxTimestamp, hydrateMessageDetail, type MessageDateGroup } from "./helpers";
import { useInboxSelection } from "./useInboxSelection";
import { mailIcons as icons } from "../ui/icons";

const flagColors: Record<string, string> = { red: "text-light-flag-red", blue: "text-light-flag-blue", green: "text-light-flag-green", orange: "text-light-flag-orange", purple: "text-purple-600" };
function HighlightedText({ text, query }: { text: string; query: string }) {
  const terms = query.trim().split(/\s+/).filter(Boolean); if (!terms.length) return <>{text}</>;
  const expression = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const pieces = text.split(new RegExp(`(${expression})`, "ig"));
  return <>{pieces.map((piece, index) => terms.some((term) => piece.toLocaleLowerCase() === term.toLocaleLowerCase()) ? <mark key={`${index}-${piece}`} className="rounded bg-light-flag-amber-container px-0.5 text-light-on-surface dark:bg-dark-flag-amber-container">{piece}</mark> : piece)}</>;
}
function avatarInitials(name: string, email: string) { return (name || email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
export interface InboxContextMenuState { x: number; y: number; messageId: string; isUnread: boolean }
export interface InboxMessageRowsProps {
  groupedMessages: MessageDateGroup[]; filteredMessages: EmailMessage[]; selectedIds: string[]; selectedMessageId: string;
  setSelectedIds: Dispatch<SetStateAction<string[]>>; setSelectedMessageId: Dispatch<SetStateAction<string>>;
  setMobileReadingOpen: Dispatch<SetStateAction<boolean>>; setContextMenu: Dispatch<SetStateAction<InboxContextMenuState | null>>;
  longPressTimer: MutableRefObject<number | null>; suppressNextRowClick: MutableRefObject<boolean>; canWriteCurrentMailbox: boolean;
  mailboxes: Mailbox[]; sharedMailboxGroups: SharedMailboxGroup[]; onEditDraft: (message: EmailMessage) => void;
  onMarkRead: (messageId: string, isRead: boolean) => void; handleCheckboxClick: ReturnType<typeof useInboxSelection>["handleCheckboxClick"];
  searchQuery: string;
}
export function InboxMessageRows({ groupedMessages, filteredMessages, selectedIds, setSelectedIds, selectedMessageId, setSelectedMessageId, setMobileReadingOpen, setContextMenu, longPressTimer, suppressNextRowClick, canWriteCurrentMailbox, mailboxes, sharedMailboxGroups, onEditDraft, onMarkRead, handleCheckboxClick, searchQuery }: InboxMessageRowsProps) {
  const { t, language } = useI18n();
  return <>
    {groupedMessages.map((group) => <React.Fragment key={group.key || group.items[0]?.id}>
      {group.label && <div className="flex h-[33px] shrink-0 items-center border-b border-light-outline-variant bg-light-surface-container-low px-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{group.label}</span></div>}
      <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
        {group.items.map((message) => {
          const selected = selectedIds.includes(message.id); const active = selectedMessageId === message.id;
          const role = [...mailboxes, ...sharedMailboxGroups.flatMap((item) => item.folders)].find((folder) => folder.id === message.folderId)?.role;
          const isSelectionMode = selectedIds.length > 0;
          return <article key={message.id} className={`group flex h-[91px] shrink-0 cursor-pointer items-start gap-gutter-md overflow-hidden border-b border-light-outline-variant px-gutter-lg py-gutter-md transition-colors dark:border-dark-outline-variant ${selected ? `${isSelectionMode ? "bg-light-surface-container-high dark:bg-dark-surface-container-high" : "desk:bg-light-surface-container-highest dark:desk:bg-dark-surface-container-highest"}` : active ? "desk:border-l-4 desk:border-light-secondary desk:bg-light-surface-container-highest dark:desk:bg-dark-surface-container-highest" : "bg-light-surface dark:bg-dark-surface desk:hover:bg-light-surface-container-low dark:desk:hover:bg-dark-surface-container-low"}`}>
            <button type="button" role="checkbox" aria-checked={selected} aria-label={t("mail.selectMessageBySender", { sender: message.from.email })} onClick={(event) => handleCheckboxClick(filteredMessages.findIndex((item) => item.id === message.id), message.id, event)} className={`mt-1 shrink-0 items-center justify-center ${isSelectionMode ? "flex h-10 w-10 rounded-full border-0" : "hidden h-5 w-5 rounded border desk:inline-flex"} ${selected ? "border-light-secondary bg-light-secondary text-white" : "border-light-outline-variant bg-transparent text-transparent group-hover:border-light-primary"}`}>{selected ? <icons.check size={22} aria-hidden="true"/> : <span aria-hidden="true"/>}</button>
            <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-secondary-container font-label text-label-md text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container desk:hidden" aria-hidden="true">{avatarInitials(message.from.name, message.from.email)}</div>
            <div role="listitem" className="flex min-w-0 flex-1 cursor-pointer flex-col gap-gutter-xs" draggable={canWriteCurrentMailbox}
              onDragStart={(event) => { if (canWriteCurrentMailbox) event.dataTransfer.setData("text/plain", message.id); }}
              onClick={() => { if (suppressNextRowClick.current) { suppressNextRowClick.current = false; return; } setSelectedMessageId(message.id); setMobileReadingOpen(true); if (role === "drafts") { void hydrateMessageDetail(message).then(onEditDraft); return; } if (canWriteCurrentMailbox && message.isUnread) onMarkRead(message.id, true); }}
              onTouchStart={() => { if (!canWriteCurrentMailbox) return; longPressTimer.current = window.setTimeout(() => { suppressNextRowClick.current = true; setSelectedIds((ids) => ids.includes(message.id) ? ids : [...ids, message.id]); }, 450); }}
              onTouchEnd={() => { if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current); }} onTouchCancel={() => { if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current); }}
              onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); setSelectedMessageId(message.id); setContextMenu({ x: event.clientX, y: event.clientY, messageId: message.id, isUnread: message.isUnread }); }}>
              <div className="flex min-w-0 items-center justify-between gap-gutter-sm">
                <div className="flex min-w-0 items-center gap-gutter-xs">
                  {message.isUnread && <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-light-secondary dark:bg-dark-secondary" aria-label={t("mail.unread")}/>}
                  <span className={`truncate ${message.isUnread ? "font-body text-title-sm text-light-on-surface dark:text-dark-on-surface" : "font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}>{message.from.name || message.from.email}</span>
                  {(message.threadCount ?? 1) > 1 && <span className="inline-flex shrink-0 items-center rounded bg-light-surface-container-low px-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant">{message.threadCount}</span>}
                </div>
                <div className="flex shrink-0 items-center gap-gutter-xs">
                  {message.flagColor && <icons.flag size={14} fill="currentColor" className={flagColors[message.flagColor] ?? "text-light-on-surface-variant"} aria-label={t("mail.flag")}/>}
                  {message.hasAttachments && <icons.paperclip size={14} className="text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-label={t("mail.hasAttachment")}/>}
                  <time className={`font-mono text-mono-sm tabular-nums ${message.isUnread ? "text-light-primary dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`} dateTime={message.receivedAt}>{formatInboxTimestamp(message.receivedAt, language)}</time>
                </div>
              </div>
              <span className={`flex min-w-0 items-center justify-between gap-gutter-xs truncate ${message.isUnread ? "font-label text-label-lg text-light-on-surface dark:text-dark-on-surface" : "font-body text-body-md text-light-on-surface dark:text-dark-on-surface"}`}><span className="truncate"><HighlightedText text={message.subject || t("mail.noSubject")} query={searchQuery}/></span>{message.attachments.some((attachment) => attachment.contentType.toLowerCase().includes("calendar")) && <icons.calendar size={15} className="shrink-0 text-light-secondary" aria-label={t("mail.calendarInvite")}/>}</span>
              {message.snippet && <p className="m-0 truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><HighlightedText text={clampSnippet(message.snippet, 100)} query={searchQuery}/></p>}
            </div>
          </article>;
        })}
      </div>
    </React.Fragment>)}
  </>;
}

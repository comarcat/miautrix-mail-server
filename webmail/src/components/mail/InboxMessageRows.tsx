import React from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { EmailMessage, Mailbox, SharedMailboxGroup } from "../../types";
import { useI18n } from "../../i18n";
import { clampSnippet, formatInboxTimestamp, hydrateMessageDetail, type MessageDateGroup } from "./helpers";
import { useInboxSelection } from "./useInboxSelection";
import { mailIcons as icons } from "../ui/icons";

const flagColors: Record<string, string> = { red: "text-light-flag-red", blue: "text-light-flag-blue", green: "text-light-flag-green", orange: "text-light-flag-orange", purple: "text-purple-600" };
function HighlightedText({ text, query }: { text: string; query: string }) {
  const term = query.trim(); if (!term) return <>{text}</>;
  const pieces = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return <>{pieces.map((piece, index) => piece.toLocaleLowerCase() === term.toLocaleLowerCase() ? <mark key={`${index}-${piece}`} className="rounded bg-light-flag-amber-container px-0.5 text-light-on-surface dark:bg-dark-flag-amber-container">{piece}</mark> : piece)}</>;
}
export interface InboxContextMenuState { x: number; y: number; messageId: string; isUnread: boolean }
export interface InboxMessageRowsProps {
  groupedMessages: MessageDateGroup[]; filteredMessages: EmailMessage[]; selectedIds: string[];
  setSelectedIds: Dispatch<SetStateAction<string[]>>; selectedMessageId: string; setSelectedMessageId: Dispatch<SetStateAction<string>>;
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
      {group.label && <h2 className="sticky top-0 z-[1] border-b border-light-outline-variant bg-light-surface-container-low px-4 py-2 font-label text-label-md text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant">{group.label}</h2>}
      {group.items.map((message) => {
        const selected = selectedIds.includes(message.id); const active = selectedMessageId === message.id;
        const initials = (message.from.name || message.from.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
        const role = [...mailboxes, ...sharedMailboxGroups.flatMap((group) => group.folders)].find((folder) => folder.id === message.folderId)?.role;
        return <article key={message.id} className={`group relative flex min-h-[88px] cursor-pointer items-start gap-3 border-b border-light-outline-variant px-4 py-3 transition-colors dark:border-dark-outline-variant ${selected ? "bg-light-surface-container-high dark:bg-dark-surface-container-high" : active ? "bg-light-surface-container-low dark:bg-dark-surface-container-low" : "bg-light-surface-container-lowest hover:bg-light-surface-container-low dark:bg-dark-surface-container-lowest dark:hover:bg-dark-surface-container-low"}`}>
          <button type="button" role="checkbox" aria-checked={selected} aria-label={t("mail.selectMessageBySender", { sender: message.from.email })} onClick={(event) => handleCheckboxClick(filteredMessages.findIndex((item) => item.id === message.id), message.id, event)} className={`absolute left-1 top-1/2 z-[1] hidden h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border text-xs md:group-hover:flex ${selected ? "border-light-secondary bg-light-secondary text-white" : "border-light-outline bg-light-surface-container-lowest group-hover:border-light-secondary dark:border-dark-outline dark:bg-dark-surface-container-lowest"}`}>{selected ? "✓" : ""}</button>
          <div role="listitem" className="flex min-w-0 flex-1 items-start gap-3 md:pl-1" draggable={canWriteCurrentMailbox}
            onDragStart={(event) => { if (canWriteCurrentMailbox) event.dataTransfer.setData("text/plain", message.id); }}
            onClick={() => { if (suppressNextRowClick.current) { suppressNextRowClick.current = false; return; } setSelectedMessageId(message.id); setMobileReadingOpen(true); if (role === "drafts") { void hydrateMessageDetail(message).then(onEditDraft); return; } if (canWriteCurrentMailbox && message.isUnread) onMarkRead(message.id, true); }}
            onTouchStart={() => { if (!canWriteCurrentMailbox) return; longPressTimer.current = window.setTimeout(() => { suppressNextRowClick.current = true; setSelectedIds((ids) => ids.includes(message.id) ? ids : [...ids, message.id]); }, 450); }}
            onTouchEnd={() => { if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current); }} onTouchCancel={() => { if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current); }}
            onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); setSelectedMessageId(message.id); setContextMenu({ x: event.clientX, y: event.clientY, messageId: message.id, isUnread: message.isUnread }); }}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-label text-label-md text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">{initials}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className={`flex min-w-0 items-center gap-1.5 truncate text-title-sm ${message.isUnread ? "font-bold text-light-on-surface dark:text-dark-on-surface" : "font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}>
                  {message.isUnread && <span className="h-2 w-2 shrink-0 rounded-full bg-light-secondary dark:bg-dark-secondary" aria-label={t("mail.unread")} />}
                  <span className="truncate">{message.from.name || message.from.email}</span>
                </span>
                <time className="shrink-0 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant" dateTime={message.receivedAt}>{formatInboxTimestamp(message.receivedAt, language)}</time>
              </span>
              <span className={`mt-1 flex min-w-0 items-center gap-1 truncate text-body-md ${message.isUnread ? "font-semibold text-light-on-surface dark:text-dark-on-surface" : "text-light-on-surface dark:text-dark-on-surface"}`}><span className="truncate"><HighlightedText text={message.subject || t("mail.noSubject")} query={searchQuery} /></span>{message.hasAttachments && <icons.paperclip aria-label={t("mail.hasAttachment")} size={14} className="shrink-0"/>}{message.flagColor && <icons.star size={14} fill="currentColor" className={`shrink-0 ${flagColors[message.flagColor] ?? "text-light-on-surface-variant"}`} aria-label={t("mail.flag")}/>}</span>
              {message.snippet && <span className="mt-1 block truncate text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><HighlightedText text={clampSnippet(message.snippet, 100)} query={searchQuery}/></span>}
            </span>
          </div>
        </article>;
      })}
    </React.Fragment>)}
  </>;
}

import React, { useEffect, useState } from "react";
import { MailPlus, Menu, Paperclip, X } from "lucide-react";

import type { Mailbox, SharedMailboxGroup, EmailMessage } from "../types";
import { ConfirmDialog } from "./common/ConfirmDialog";
import { InboxToolbar } from "./mail/InboxToolbar";
import { FolderSidebar } from "./mail/FolderSidebar";
import { MessageList } from "./mail/MessageList";
import { ReadingPane } from "./mail/ReadingPane";
import { InboxLayout } from "./mail/InboxLayout";
import { MenusAndDialogs } from "./mail/MenusAndDialogs";
import { useMessagePages } from "./mail/useMessagePages";
import { useInboxSelection } from "./mail/useInboxSelection";
import { useSelectedMessageDetail } from "./mail/useSelectedMessageDetail";
import { useI18n } from "../i18n";
import {
  clamp,
  clampSnippet,
  compareMailboxLabels,
  FLAG_COLORS,
  formatBytes,
  formatReceivedAt,
  groupMessagesByDate,
  hydrateMessageDetail,
  LIST_WIDTH_DEFAULT,
  LIST_WIDTH_MIN,
  LIST_WIDTH_KEY,
  maxListWidth,
  readStoredListWidth,
  sortCustomFolders,
  sortSystemFolders,
  statusIconSrc,
  type FlagColor,
} from "./mail/helpers";

interface InboxViewProps {
  mailboxes: Mailbox[];
  sharedMailboxGroups: SharedMailboxGroup[];
  messages: EmailMessage[];
  onFolderChange: (mailboxId: string, folderId: string) => void;
  onComposeClick: () => void;
  onOpenRulesClick: () => void;
  onRefreshMessages: () => Promise<void>;
  onReplyMessage: (message: EmailMessage) => void;
  onReplyAllMessage: (message: EmailMessage) => void;
  onForwardMessage: (message: EmailMessage) => void;
  onEditDraft: (message: EmailMessage) => void;
  currentFolderId: string;
  currentMailboxId: string;

  onMarkRead: (messageId: string, isRead: boolean) => void;
  onDeleteMessage: (messageId: string, permanent?: boolean) => void;
  onArchiveSelected: (messageId: string) => void;
  onJunkSelected: (messageId: string) => void;
  onMoveMessage: (
    messageId: string,
    targetFolderId: string,
    targetMailboxId?: string,
  ) => void;
  onCreateFolder: (name: string, parentId?: string | null) => Promise<void>;
  onMoveFolder: (folderId: string, parentId: string | null) => Promise<void>;
  onRenameFolder: (folderId: string, name: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  folderError?: string | null;
  canManagePersonalFolders: boolean;

  // If the backend returns these counts, InboxView can ask for confirmation with context.
  // (If absent, it falls back to a generic confirmation.)
  getFolderMessageCount?: (folderId: string) => number | undefined;

  // Bulk operations: one round trip per message, issued together by App.tsx.
  onMarkReadMany: (messageIds: string[], isRead: boolean) => Promise<void>;
  onMoveMessages: (
    messageIds: string[],
    targetFolderId: string,
  ) => Promise<void>;
  onDeleteMessages: (
    messageIds: string[],
    permanent?: boolean,
  ) => Promise<void>;
  onFlagMessage: (messageId: string, color: string | null) => Promise<void>;
  canWriteCurrentMailbox: boolean;
  quotaUsedBytes?: number;
  quotaBytes?: number;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const term = query.trim();
  if (!term) return <>{text}</>;
  const pieces = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return <>{pieces.map((piece, index) => piece.toLocaleLowerCase() === term.toLocaleLowerCase() ? <mark key={`${index}-${piece}`}>{piece}</mark> : piece)}</>;
}

export const InboxView: React.FC<InboxViewProps> = ({
  mailboxes,
  sharedMailboxGroups,
  messages,
  onFolderChange,
  onComposeClick,
  onOpenRulesClick,
  onRefreshMessages,
  onReplyMessage,
  onReplyAllMessage,
  onForwardMessage,
  onEditDraft,
  currentFolderId,
  currentMailboxId,
  onMarkRead,
  onDeleteMessage,
  onArchiveSelected,
  onJunkSelected,
  onMoveMessage,
  onCreateFolder,
  onMoveFolder,
  onRenameFolder,
  onDeleteFolder,
  folderError,
  canManagePersonalFolders,
  getFolderMessageCount,
  onMarkReadMany,
  onMoveMessages,
  onDeleteMessages,
  onFlagMessage,
  canWriteCurrentMailbox,
  quotaUsedBytes = 0,
  quotaBytes = 0,
}) => {
  const { t, language } = useI18n();
  const flagTranslationKeys: Record<FlagColor, "mail.flagColor.red" | "mail.flagColor.blue" | "mail.flagColor.green" | "mail.flagColor.orange" | "mail.flagColor.purple"> = {
    red: "mail.flagColor.red",
    blue: "mail.flagColor.blue",
    green: "mail.flagColor.green",
    orange: "mail.flagColor.orange",
    purple: "mail.flagColor.purple",
  };
  const flagLabel = (color: FlagColor) => t(flagTranslationKeys[color]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [folderDrawerOpen, setFolderDrawerOpen] = useState(false);
  const [mobileReadingOpen, setMobileReadingOpen] = useState(false);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [moveFolderQuery, setMoveFolderQuery] = useState("");
  const page = useMessagePages(currentMailboxId, currentFolderId, messages, searchQuery.trim());
  const listMessages = page.messages;
  const [selectedMessageId, setSelectedMessageId] = useState<string>(messages[0]?.id || "");

  // Multi-select: ids currently ticked, plus the anchor row for shift-click ranges.

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    messageId: string;
    isUnread: boolean;
  } | null>(null);

  const [flagMenu, setFlagMenu] = useState<{
    x: number;
    y: number;
    messageIds: string[];
  } | null>(null);
  const [groupByFlag, setGroupByFlag] = useState(false);
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [folderDialogFolderId, setFolderDialogFolderId] = useState<
    string | null
  >(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderParentId, setNewFolderParentId] = useState("");
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const showInfoDialog = (title: string, message: string) =>
    setConfirmState({
      title,
      message,
      onConfirm: () => setConfirmState(null),
    });
  const [collapsedSharedMailboxIds, setCollapsedSharedMailboxIds] = useState<
    string[]
  >([]);

  const contextMenuRef = React.useRef<HTMLDivElement | null>(null);
  const longPressTimer = React.useRef<number | null>(null);
  const suppressNextRowClick = React.useRef(false);

  // Message list column width, draggable via the splitter next to it.
  const [listWidth, setListWidth] = useState<number>(readStoredListWidth);
  const [isResizingList, setIsResizingList] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LIST_WIDTH_KEY, String(listWidth));
    }
  }, [listWidth]);

  // Keep the column within bounds if the window shrinks below the stored width.
  useEffect(() => {
    const onResize = () =>
      setListWidth((w) => clamp(w, LIST_WIDTH_MIN, maxListWidth()));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const filteredMessages = listMessages;
  const { selectedIds, setSelectedIds, clearSelection, toggleSelectAll: toggleSelectAllVisible, handleCheckboxClick } = useInboxSelection(filteredMessages);

  const currentMessage =
    listMessages.find((m) => m.id === selectedMessageId) || filteredMessages[0];
  const allFolders = [...mailboxes, ...sharedMailboxGroups.flatMap((group) => group.folders)];
  const currentFolder = allFolders.find((folder) => folder.id === currentFolderId);
  const unreadCount = filteredMessages.filter((message) => message.isUnread).length;

  const dateGroupedMessages = groupMessagesByDate(
    filteredMessages,
    language,
    t("mail.today"),
    t("mail.yesterday"),
  );

  const flagGroupedMessages = [
    ...FLAG_COLORS.map((color) => ({
      key: `flag-${color}`,
      label: t("mail.flagGroup", { color: flagLabel(color) }),
      items: filteredMessages.filter((msg) => msg.flagColor === color),
    })).filter((group) => group.items.length > 0),
    {
      key: "flag-none",
      label: t("mail.noFlag"),
      items: filteredMessages.filter((msg) => !msg.flagColor),
    },
  ].filter((group) => group.items.length > 0);

  const groupedMessages = groupByFlag
    ? flagGroupedMessages
    : dateGroupedMessages;

  // --- Message list column splitter ---
  const resizeStartRef = React.useRef<{ x: number; width: number } | null>(
    null,
  );

  const handleResizerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeStartRef.current = { x: e.clientX, width: listWidth };
    setIsResizingList(true);
  };

  const handleResizerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = resizeStartRef.current;
    if (!start) return;
    setListWidth(
      clamp(
        start.width + (e.clientX - start.x),
        LIST_WIDTH_MIN,
        maxListWidth(),
      ),
    );
  };

  const handleResizerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeStartRef.current) return;
    resizeStartRef.current = null;
    setIsResizingList(false);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleResizerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 50 : 16;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setListWidth((w) => clamp(w - step, LIST_WIDTH_MIN, maxListWidth()));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setListWidth((w) => clamp(w + step, LIST_WIDTH_MIN, maxListWidth()));
    } else if (e.key === "Home") {
      e.preventDefault();
      setListWidth(LIST_WIDTH_DEFAULT);
    }
  };

  // A right-click on a row inside a multi-row selection acts on the whole selection.
  const actionTargetIds = (messageId: string) =>
    selectedIds.length > 1 && selectedIds.includes(messageId)
      ? selectedIds
      : [messageId];

  const allVisibleSelected = filteredMessages.length > 0 && filteredMessages.every((m) => selectedIds.includes(m.id));

  const handleBulkMarkRead = async (isRead: boolean) => {
    if (!canWriteCurrentMailbox || selectedIds.length === 0) return;
    await onMarkReadMany(selectedIds, isRead);
    clearSelection();
  };

  const handleBulkMove = async (targetFolderId: string) => {
    if (!canWriteCurrentMailbox || !targetFolderId || selectedIds.length === 0)
      return;
    await onMoveMessages(selectedIds, targetFolderId);
    clearSelection();
  };

  const handleBulkDelete = async (permanent: boolean) => {
    if (!canWriteCurrentMailbox || selectedIds.length === 0) return;
    if (selectedIds.includes(selectedMessageId)) {
      setSelectedMessageId("");
    }
    await onDeleteMessages(selectedIds, permanent);
    clearSelection();
  };

  const moveDisplayedToFolder = () => {
    if (!displayedMessage || !canWriteCurrentMailbox) return;
    setSelectedIds([displayedMessage.id]);
    setBulkMoveOpen(true);
  };

  const requestToolbarDelete = () => {
    if (!canWriteCurrentMailbox) return;
    const messageIds = selectedIds.length > 0 ? [...selectedIds] : displayedMessage ? [displayedMessage.id] : [];
    if (messageIds.length === 0) return;
    setConfirmState({
      title: t("mail.confirmDeleteTitle"),
      message: messageIds.length > 1 ? t("mail.confirmDeleteMany", { count: messageIds.length }) : t("mail.confirmDeleteOne"),
      onConfirm: () => {
        setConfirmState(null);
        if (selectedIds.length > 0) void handleBulkDelete(false);
        else onDeleteMessage(messageIds[0]);
      },
    });
  };

  const openFlagMenu = (messageIds: string[], x?: number, y?: number) => {
    if (!canWriteCurrentMailbox || messageIds.length === 0) return;
    setFlagMenu({
      messageIds,
      x: x ?? 180,
      y: y ?? 96,
    });
  };

  const applyFlag = async (color: FlagColor | null) => {
    if (!canWriteCurrentMailbox || !flagMenu) return;
    const ids = flagMenu.messageIds;
    setFlagMenu(null);
    await Promise.all(ids.map((id) => onFlagMessage(id, color)));
    clearSelection();
  };

  const getContextMenuTop = (y: number) => {
    const menuHeight = 330;
    return clamp(y, 8, Math.max(8, window.innerHeight - menuHeight - 8));
  };

  const getContextMenuStyle = (x: number, y: number): React.CSSProperties => {
    const menuWidth = 220;
    return {
      top: getContextMenuTop(y),
      left: clamp(x, 8, Math.max(8, window.innerWidth - menuWidth - 8)),
    };
  };

  // If context menu is open, keep UX stable: don't accidentally show bulk UI
  // while the menu is being used.
  useEffect(() => {
    if (contextMenu) return;
  }, [contextMenu]);

  // Switching folders drops the selection entirely; a message refresh only drops ids
  // that no longer exist, so a bulk action is not cancelled by its own refresh.
  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => listMessages.some((m) => m.id === id));
      return next.length === prev.length ? prev : next;
    });
  }, [listMessages, setSelectedIds]);

  // Dismiss the context menu on Escape, any outside click, or scroll/resize.
  useEffect(() => {
    if (!contextMenu && !flagMenu) return;

    const close = () => {
      setContextMenu(null);
      setFlagMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };

    // Capture-phase scroll fires for scrolls ANYWHERE, including the submenu's own
    // list. Closing on those would dismiss the menu while the user is scrolling
    // through folders, so ignore scrolls that originate inside the menu.
    const onScroll = (e: Event) => {
      const el = contextMenuRef.current;
      const target = e.target;
      if (el && target instanceof Node && el.contains(target)) return;
      close();
    };

    document.addEventListener("click", close);
    document.addEventListener("contextmenu", close);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);

    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("contextmenu", close);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [contextMenu, flagMenu]);

  const { detailMessage, isLoadingDetail } = useSelectedMessageDetail(selectedMessageId, currentMessage);
  const displayedMessage = detailMessage ?? currentMessage;
  const refreshMessages = async () => {
    await Promise.all([onRefreshMessages(), page.reload()]);
  };

  const sortedSharedMailboxGroups = [...sharedMailboxGroups].sort((a, b) =>
    compareMailboxLabels(
      a.account.address || a.account.name || "",
      b.account.address || b.account.name || "",
    ),
  );

  const toggleSharedMailboxCollapsed = (mailboxId: string) => {
    setCollapsedSharedMailboxIds((prev) =>
      prev.includes(mailboxId)
        ? prev.filter((id) => id !== mailboxId)
        : [...prev, mailboxId],
    );
  };

  const changeFolder = (mailboxId: string, folderId: string) => {
    setFolderDrawerOpen(false);
    setMobileReadingOpen(false);
    setSelectedMessageId("");
    setContextMenu(null);
    setFlagMenu(null);
    clearSelection();
    onFolderChange(mailboxId, folderId);
  };

  const handleSharedMailboxHeaderKeyDown = (
    mailboxId: string,
    e: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    toggleSharedMailboxCollapsed(mailboxId);
  };

  const deleteFolderWithConfirm = async (folderId: string) => {
    if (!canManagePersonalFolders) return;
    const maybeCount = getFolderMessageCount?.(folderId);

    const hasMails = typeof maybeCount === "number" && maybeCount > 0;
    const label = hasMails
      ? `Delete this folder and ALL messages inside?${maybeCount != null ? ` (${maybeCount} messages)` : ""}`
      : "Delete this folder?";

    setConfirmState({
      title: t("mail.deleteFolder"),
      message: label,
      onConfirm: () => {
        setConfirmState(null);
        void onDeleteFolder(folderId);
      },
    });
  };

  const renderCustomFolderLinks = (
    folders: Mailbox[],
    mailboxId: string,
    parentId: string | null = null,
    level = 0,
  ): React.ReactNode =>
    sortCustomFolders(
      folders.filter(
        (folder) =>
          folder.role === "custom" && (folder.parentId ?? null) === parentId,
      ),
    ).map((folder) => (
      <React.Fragment key={folder.id}>
        <a
          data-folder-id={folder.id}
          className={`wm-nav-item ${currentMailboxId === mailboxId && currentFolderId === folder.id ? "active" : ""}`}
          href={`#${folder.id}`}
          draggable={canManagePersonalFolders}
          onDragStart={(e) => {
            if (!canManagePersonalFolders) return;
            e.dataTransfer.setData(
              "application/x-miautrix-folder-id",
              folder.id,
            );
            e.dataTransfer.effectAllowed = "move";
          }}
          onClick={(e) => {
            e.preventDefault();
            changeFolder(mailboxId, folder.id);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!canManagePersonalFolders) return;

            setFolderDialogFolderId(folder.id);
            setNewFolderName(folder.name);
            setNewFolderParentId(folder.parentId ?? "");
            setFolderDialogOpen(true);
          }}
          onDragOver={(e) => {
            if (!canManagePersonalFolders) return;
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.classList.add("drag-over");
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.classList.remove("drag-over");
          }}
          onDrop={(e) => {
            if (!canManagePersonalFolders) return;
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.classList.remove("drag-over");

            const movedFolderId = e.dataTransfer.getData(
              "application/x-miautrix-folder-id",
            );
            if (movedFolderId) {
              const targetId = (e.currentTarget as HTMLElement)
                .closest("[data-folder-id]")
                ?.getAttribute("data-folder-id");
              const parentId = targetId ?? folder.id;

              if (movedFolderId === parentId) {
                showInfoDialog(
                  t("mail.cannotMoveFolder"),
                  t("mail.folderCannotMoveInsideSelf"),
                );
                return;
              }

              onMoveFolder(movedFolderId, parentId).catch((err) => {
                console.error("Failed to move folder", {
                  folderId: movedFolderId,
                  parentId,
                  err,
                });
                showInfoDialog(
                  t("mail.folderMoveFailed"),
                  t("mail.folderMoveFailedDetail", { error: err?.message ?? String(err) }),
                );
              });
              return;
            }

            const messageId = e.dataTransfer.getData("text/plain");
            if (messageId) onMoveMessage(messageId, folder.id, mailboxId);
          }}
        >
          <div
            className="wm-nav-icon"
            style={{ paddingLeft: `${20 + level * 14}px` }}
          >
            <img src="/images/icons/webmail/inbox.png" alt="" />
            <span>{folder.name}</span>
          </div>
        </a>
        {renderCustomFolderLinks(folders, mailboxId, folder.id, level + 1)}
      </React.Fragment>
    ));

  const handlePrint = () => {
    // Context-menu sets selectedMessageId + displayedMessage; scoped CSS in print mode
    // will ensure only the reading pane content is visible/printed.
    window.print();
  };

  return (
    <div
      className={`webmail-layout ${isResizingList ? "is-resizing-col" : ""}`}
    >
      <InboxToolbar
        onComposeClick={onComposeClick}
        onRefreshMessages={refreshMessages}
        onOpenRulesClick={onOpenRulesClick}
        canWriteCurrentMailbox={canWriteCurrentMailbox}
        selectedIds={selectedIds}
        displayedMessage={displayedMessage}
        onArchiveSelected={onArchiveSelected}
        onJunkSelected={onJunkSelected}
        onMoveDisplayed={moveDisplayedToFolder}
        onMarkDisplayedRead={onMarkRead}
        onRequestDelete={requestToolbarDelete}
        openFlagMenu={openFlagMenu}
        handlePrint={handlePrint}
      />
      {/* 3-Column Layout: Folders Sidebar -> Message List -> Reading Pane */}
      <InboxLayout className={mobileReadingOpen ? "is-mobile-reading" : ""}>
        {/* Left Sidebar */}
        <FolderSidebar className={folderDrawerOpen ? "is-mobile-open" : ""}>
          <div className="wm-nav-section">
            <div className="wm-nav-head">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
              {t("mail.myMailbox")}
            </div>

            {sortSystemFolders(
              mailboxes.filter((f) => f.role !== "custom"),
            ).map((mb) => (
              <a
                key={mb.id}
                className={`wm-nav-item ${currentFolderId === mb.id ? "active" : ""}`}
                href={`#${mb.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  changeFolder(mb.mailboxId ?? currentMailboxId, mb.id);
                }}
                onDragOver={(e) => {
                  if (!canWriteCurrentMailbox) return;
                  e.preventDefault();
                  e.currentTarget.classList.add("drag-over");
                }}
                onDragLeave={(e) => {
                  e.currentTarget.classList.remove("drag-over");
                }}
                onDrop={(e) => {
                  if (!canWriteCurrentMailbox) return;
                  e.preventDefault();
                  e.currentTarget.classList.remove("drag-over");
                  const movedFolderId = e.dataTransfer.getData(
                    "application/x-miautrix-folder-id",
                  );
                  if (movedFolderId) {
                    if (movedFolderId === mb.id) {
                      showInfoDialog(
                        t("mail.cannotMoveFolder"),
                        t("mail.folderCannotMoveInsideSelf"),
                      );
                      return;
                    }

                    onMoveFolder(movedFolderId, mb.id).catch((err) => {
                      console.error("Failed to move folder", {
                        folderId: movedFolderId,
                        parentId: mb.id,
                        err,
                      });
                      showInfoDialog(
                        t("mail.folderMoveFailed"),
                        t("mail.folderMoveFailedDetail", { error: err?.message ?? String(err) }),
                      );
                    });
                    return;
                  }

                  const messageId = e.dataTransfer.getData("text/plain");
                  if (messageId) onMoveMessage(messageId, mb.id);
                }}
              >
                <div className="wm-nav-icon">
                  <img src={`/images/icons/webmail/${mb.icon}`} alt="" />
                  <span>{mb.name}</span>
                </div>
                {mb.unreadEmails > 0 && (
                  <span className="badge">{mb.unreadEmails}</span>
                )}
              </a>
            ))}
          </div>

          <div className="wm-nav-section">
            <div
              className="wm-nav-head"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>{t("mail.personalFolders")}</span>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!canManagePersonalFolders}
                style={{ padding: "0 4px", cursor: "pointer" }}
                onClick={(e) => {
                  e.stopPropagation();
                  setFolderDialogFolderId(null);
                  setNewFolderName("");
                  setNewFolderParentId("");
                  setFolderDialogOpen(true);
                }}
              >
                +
              </button>
            </div>

            {renderCustomFolderLinks(
              mailboxes,
              mailboxes[0]?.mailboxId ?? currentMailboxId,
            )}
            {folderError && !folderDialogOpen && (
              <div role="alert" className="wm-folder-error">
                {folderError}
              </div>
            )}
            {folderDialogOpen && (
              <div className="wm-dialog-backdrop" role="presentation">
                <form
                  className="wm-folder-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="folder-dialog-title"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (!newFolderName.trim()) return;
                    try {
                      if (folderDialogFolderId)
                        await onMoveFolder(
                          folderDialogFolderId,
                          newFolderParentId || null,
                        );
                      else
                        await onCreateFolder(
                          newFolderName.trim(),
                          newFolderParentId || null,
                        );
                      setFolderDialogOpen(false);
                    } catch {
                      // The server message is rendered in the sidebar error area.
                    }
                  }}
                >
                  <h2 id="folder-dialog-title">
                    {folderDialogFolderId
                      ? t("mail.movePersonalFolder")
                      : t("mail.createPersonalFolder")}
                  </h2>
                  <label>
                    {t("mail.folderName")}
                    <input
                      autoFocus
                      value={newFolderName}
                      onChange={(event) => setNewFolderName(event.target.value)}
                    />
                  </label>
                  <label>
                    {t("mail.parentFolder")}
                    <select
                      value={newFolderParentId}
                      onChange={(event) =>
                        setNewFolderParentId(event.target.value)
                      }
                    >
                      <option value="">{t("mail.topLevel")}</option>
                      {sortCustomFolders(
                        mailboxes.filter(
                          (folder) =>
                            folder.role === "custom" &&
                            folder.id !== folderDialogFolderId,
                        ),
                      ).map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {folderError && (
                    <div role="alert" className="wm-folder-error">
                      {folderError}
                    </div>
                  )}
                  <div className="wm-folder-dialog-actions">
                    {folderDialogFolderId && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                          void deleteFolderWithConfirm(folderDialogFolderId);
                          setFolderDialogOpen(false);
                        }}
                      >
                        {t("common.delete")}
                      </button>
                    )}
                    {folderDialogFolderId && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={async () => {
                          try {
                            await onRenameFolder(
                              folderDialogFolderId,
                              newFolderName.trim(),
                            );
                            setFolderDialogOpen(false);
                          } catch {
                            /* The server message is rendered in the sidebar error area. */
                          }
                        }}
                        disabled={!newFolderName.trim()}
                      >
                        {t("common.rename")}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setFolderDialogOpen(false)}
                    >
                      {t("common.cancel")}
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!newFolderName.trim()}
                    >
                      {folderDialogFolderId ? t("common.move") : t("common.create")}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {sharedMailboxGroups.length > 0 && (
            <div className="wm-nav-section">
              <div className="wm-nav-head">{t("mail.sharedMailboxes")}</div>
              {sortedSharedMailboxGroups.map((group) => {
                const systemFolders = sortSystemFolders(
                  group.folders.filter((f) => f.role !== "custom"),
                );
                const isCollapsed = collapsedSharedMailboxIds.includes(
                  group.account.id,
                );
                const label = group.account.address || group.account.name;
                return (
                  <div key={group.account.id}>
                    <div
                      className="wm-nav-head wm-shared-mailbox-head"
                      style={{
                        paddingLeft: "16px",
                        fontSize: "13px",
                        cursor: "pointer",
                      }}
                      role="button"
                      tabIndex={0}
                      aria-expanded={!isCollapsed}
                      onClick={() =>
                        toggleSharedMailboxCollapsed(group.account.id)
                      }
                      onKeyDown={(e) =>
                        handleSharedMailboxHeaderKeyDown(group.account.id, e)
                      }
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        style={{
                          transform: isCollapsed ? "rotate(-90deg)" : undefined,
                        }}
                      >
                        <polyline points="6 9 12 15 18 9"></polyline>
                      </svg>
                      <span>{label}</span>
                      <span className="wm-access-badge">{group.account.accessLevel === "write" ? t("mail.readWrite") : t("mail.readOnly")}</span>
                    </div>
                    {!isCollapsed && (
                      <>
                        {systemFolders.map((folder) => (
                          <a
                            key={folder.id}
                            className={`wm-nav-item ${currentMailboxId === group.account.id && currentFolderId === folder.id ? "active" : ""}`}
                            href={`#${folder.id}`}
                            onClick={(e) => {
                              e.preventDefault();
                              changeFolder(group.account.id, folder.id);
                            }}
                          >
                            <div className="wm-nav-icon">
                              <img
                                src={`/images/icons/webmail/${folder.icon}`}
                                alt=""
                              />
                              <span>{folder.name}</span>
                            </div>
                            {folder.unreadEmails > 0 && (
                              <span className="badge">
                                {folder.unreadEmails}
                              </span>
                            )}
                          </a>
                        ))}
                        {group.folders
                          .filter((folder) => folder.role === "custom")
                          .map((folder) => (
                            <React.Fragment key={folder.id}>
                              <a
                                className={`wm-nav-item ${currentMailboxId === group.account.id && currentFolderId === folder.id ? "active" : ""}`}
                                href={`#${folder.id}`}
                                onClick={(event) => {
                                  event.preventDefault();
                                  changeFolder(group.account.id, folder.id);
                                }}
                              >
                                <div className="wm-nav-icon">
                                  <img
                                    src="/images/icons/webmail/inbox.png"
                                    alt=""
                                  />
                                  <span>{folder.name}</span>
                                </div>
                                {folder.unreadEmails > 0 && (
                                  <span className="badge">
                                    {folder.unreadEmails}
                                  </span>
                                )}
                              </a>
                              <div className="wm-folder-readonly-hint">
                                Ask an admin to move or delete this folder
                              </div>
                            </React.Fragment>
                          ))}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div
            className="wm-nav-section"
            style={{ marginTop: "auto", padding: "16px" }}
          >
            <div
              style={{
                fontSize: "12px",
                color: "var(--neutral-body)",
                marginBottom: "6px",
              }}
            >
              Mailbox Quota ({formatBytes(quotaUsedBytes)} /{" "}
              {quotaBytes > 0 ? formatBytes(quotaBytes) : t("mail.unlimited")})
            </div>
            <div
              style={{
                height: "6px",
                background: "#e2e8f0",
                borderRadius: "3px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width:
                    quotaBytes > 0
                      ? `${Math.min(100, Math.max(0, (quotaUsedBytes / quotaBytes) * 100))}%`
                      : "0%",
                  height: "100%",
                  background: "var(--iris-violet)",
                }}
              ></div>
            </div>
          </div>
        </FolderSidebar>
        {folderDrawerOpen && <button type="button" className="wm-folder-drawer-scrim" aria-label={t("mail.closeFolders")} onClick={() => setFolderDrawerOpen(false)} />}

        {/* Center Message List */}
        <MessageList style={{ width: listWidth, flex: `0 0 ${listWidth}px` }}>
          <div className="wm-mobile-inbox-heading">
            <button type="button" className="btn btn-secondary mobile-folder-toggle" aria-label={folderDrawerOpen ? t("mail.closeFolders") : t("mail.openFolders")} onClick={() => setFolderDrawerOpen((open) => !open)}>
              {folderDrawerOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div className="wm-mobile-inbox-title">
              <h1>{currentFolder?.name ?? t("nav.mail")}</h1>
              {unreadCount > 0 && <span className="wm-mobile-unread-count">{unreadCount}</span>}
            </div>
          </div>
          <div className="msg-search-bar">
            <button type="button" className="btn btn-secondary wm-desktop-folder-toggle" aria-label={folderDrawerOpen ? t("mail.closeFolders") : t("mail.openFolders")} onClick={() => setFolderDrawerOpen((open) => !open)}>
              {folderDrawerOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <button
              type="button"
              className={`btn ${groupByFlag ? "btn-primary" : "btn-secondary"}`}
              style={{
                padding: "6px 10px",
                fontSize: "12px",
                whiteSpace: "nowrap",
              }}
              onClick={() => setGroupByFlag((value) => !value)}
              title={t("mail.groupByFlag")}
            >
              {t("mail.flags")}
            </button>
            <input
              type="checkbox"
              className="msg-select-box"
              title={t("mail.selectAll")}
              checked={allVisibleSelected}
              onChange={toggleSelectAllVisible}
              onClick={(e) => e.stopPropagation()}
              aria-label={t("mail.selectAll")}
            />
            {searchQuery.trim() && <span className="wm-search-scope">{t("mail.searchFolder")}</span>}
            <input
              className="input-base"
              type="text"
              placeholder={t("mail.searchMailbox")}
              style={{ padding: "6px 12px", fontSize: "14px", flex: 1 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={t("mail.searchMailbox")}
            />
          </div>

          {selectedIds.length > 0 && (
            <div
              className="msg-bulk-bar"
              role="toolbar"
              aria-label={t("mail.bulkActions")}
            >
              <span className="msg-bulk-count">{t("mail.selectedCount", { count: selectedIds.length })}</span>
              <button type="button" className="btn btn-secondary" disabled={!canWriteCurrentMailbox} onClick={() => void Promise.all(selectedIds.map((id) => onArchiveSelected(id))).then(clearSelection)}>
                {t("mail.archive")}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!canWriteCurrentMailbox}
                onClick={() => handleBulkMarkRead(true)}
              >
                {t("mail.markRead")}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!canWriteCurrentMailbox}
                onClick={() => handleBulkMarkRead(false)}
              >
                {t("mail.markUnread")}
              </button>
              <button type="button" className="btn btn-secondary" disabled={!canWriteCurrentMailbox} onClick={() => setBulkMoveOpen(true)}>{t("mail.moveToFolder")}</button>
              <button type="button" className="btn btn-secondary" disabled={!canWriteCurrentMailbox} onClick={() => openFlagMenu(selectedIds)}>{t("mail.flag")}</button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!canWriteCurrentMailbox}
                onClick={requestToolbarDelete}
              >
                {t("mail.delete")}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={clearSelection}
              >
                {t("common.clear")}
              </button>
            </div>
          )}

          <div style={{ flex: 1, overflowY: "auto" }} role="list">
            {page.error && <div role="alert" className="wm-state-error">{t("mail.messagesLoadError")} <button type="button" onClick={() => void page.reload()}>{t("common.retry")}</button></div>}
            {page.loading && filteredMessages.length === 0 ? (
              <div role="status" className="wm-state-loading">{t("mail.loadingMessages")}</div>
            ) : filteredMessages.length === 0 ? (
              <div
                style={{
                  padding: "24px",
                  textAlign: "center",
                  color: "var(--neutral-body)",
                }}
              >
                {t("mail.noMessages")}
              </div>
            ) : (
              groupedMessages.map((group) => (
                <React.Fragment key={group.key || group.items[0]?.id}>
                  {group.label && (
                    <div className="wm-date-group !border-b !border-light-outline-variant !bg-light-surface-container-low !px-gutter-md !py-gutter-sm !font-label !text-label-md !text-light-on-surface-variant dark:!border-dark-outline-variant dark:!bg-dark-surface-container-low dark:!text-dark-on-surface-variant">{group.label}</div>
                  )}

                  {group.items.map((msg) => (
                    <div
                      key={msg.id}
                      className={`msg-row flex items-start ${selectedIds.includes(msg.id) ? "selected" : ""}`}
                    >
                      <input
                        declare-hidden-index="true"
                        type="checkbox"
                        className="msg-select-box"
                        checked={selectedIds.includes(msg.id)}
                        onChange={() => {
                          // Controlled input requirement: state is updated by onClick/toggleSelected
                        }}
                        onClick={(e) =>
                          handleCheckboxClick(
                            filteredMessages.findIndex((m) => m.id === msg.id),
                            msg.id,
                            e,
                          )
                        }
                        aria-label={t("mail.selectMessageBySender", { sender: msg.from.email })}
                      />
                      <div
                        role="listitem"
                        className={`msg-item !flex !min-h-[78px] !flex-col !gap-gutter-xs !border-b !border-light-outline-variant !px-gutter-md !py-gutter-md !font-body dark:!border-dark-outline-variant ${selectedMessageId === msg.id ? "active !border-l-4 !border-l-light-secondary !bg-light-surface-container-highest dark:!border-l-dark-secondary dark:!bg-dark-surface-container-highest" : "!border-l-4 !border-l-transparent !bg-light-surface-container-lowest dark:!bg-dark-surface-container-lowest"} ${
                          msg.isUnread ? "unread" : ""
                        }`}
                        draggable={canWriteCurrentMailbox}
                        onDragStart={(e) => {
                          if (!canWriteCurrentMailbox) return;
                          e.dataTransfer.setData("text/plain", msg.id);
                        }}
                        onClick={() => {
                          if (suppressNextRowClick.current) {
                            suppressNextRowClick.current = false;
                            return;
                          }
                          setSelectedMessageId(msg.id);
                          setMobileReadingOpen(true);
                          const activeFolderRole = [
                            ...mailboxes,
                            ...sharedMailboxGroups.flatMap(
                              (group) => group.folders,
                            ),
                          ].find(
                            (folder) => folder.id === currentFolderId,
                          )?.role;
                          if (activeFolderRole === "drafts") {
                            void hydrateMessageDetail(msg).then(onEditDraft);
                            return;
                          }
                          if (canWriteCurrentMailbox && msg.isUnread)
                            onMarkRead(msg.id, true);
                        }}
                        onTouchStart={() => {
                          if (!canWriteCurrentMailbox) return;
                          longPressTimer.current = window.setTimeout(() => {
                            suppressNextRowClick.current = true;
                            setSelectedIds((ids) => ids.includes(msg.id) ? ids : [...ids, msg.id]);
                          }, 450);
                        }}
                        onTouchEnd={() => { if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current); }}
                        onTouchCancel={() => { if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current); }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedMessageId(msg.id);
                          setContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            messageId: msg.id,
                            isUnread: msg.isUnread,
                          });
                        }}
                      >
                        <div className="msg-from !flex !items-center !justify-between !gap-gutter-sm !font-body !text-title-sm !text-light-on-surface dark:!text-dark-on-surface">
                          <span className="wm-message-avatar" aria-hidden="true">{(msg.from.name || msg.from.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
                          <span>
                            {msg.isUnread ? "● " : ""}
                            {msg.flagColor && (
                              <span
                                style={{
                                  display: "inline-block",
                                  width: "8px",
                                  height: "8px",
                                  borderRadius: "50%",
                                  backgroundColor: `var(--flag-${msg.flagColor})`,
                                  marginRight: "6px",
                                }}
                                title={`Flag: ${msg.flagColor}`}
                              />
                            )}
                            {msg.from.name || msg.from.email}
                          </span>
                          <span className="msg-time">
                            {formatReceivedAt(msg.receivedAt)}
                          </span>
                        </div>
                        <div
                          className="msg-subj !flex !items-center !gap-gutter-xs !font-body !text-title-sm !font-semibold !text-light-on-surface dark:!text-dark-on-surface"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
                          <img
                            src={statusIconSrc(msg.isUnread)}
                            alt=""
                            style={{
                              width: "14px",
                              opacity: msg.isUnread ? 1 : 0.7,
                            }}
                          />
                          <span><HighlightedText text={msg.subject} query={searchQuery} /></span>
                          {msg.hasAttachments && <Paperclip aria-label={t("mail.hasAttachment")} size={14} />}
                        </div>
                        <div
                          className="msg-snippet !font-body !text-body-sm !text-light-on-surface-variant dark:!text-dark-on-surface-variant"
                          style={{
                            color: "var(--neutral-body)",
                            fontFamily: "var(--font-mono)",
                          }}
                        >
                          <HighlightedText text={clampSnippet(msg.snippet || "", 100)} query={searchQuery} />
                        </div>
                      </div>
                    </div>
                  ))}
                </React.Fragment>
              ))
            )}
            {page.hasMore && <div className="wm-load-more"><button type="button" className="btn btn-secondary" onClick={() => void page.loadMore()} disabled={page.loadingMore}>{page.loadingMore ? t("mail.loadingMore") : t("mail.loadMore")}</button></div>}
          </div>
        </MessageList>

        {/* Splitter: drag to resize the message list column. */}
        <div
          className="wm-col-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label={t("mail.resizeMessageList")}
          aria-valuenow={listWidth}
          aria-valuemin={LIST_WIDTH_MIN}
          aria-valuemax={maxListWidth()}
          tabIndex={0}
          title={t("mail.resizeMessageListHint")}
          onPointerDown={handleResizerPointerDown}
          onPointerMove={handleResizerPointerMove}
          onPointerUp={handleResizerPointerUp}
          onPointerCancel={handleResizerPointerUp}
          onDoubleClick={() => setListWidth(LIST_WIDTH_DEFAULT)}
          onKeyDown={handleResizerKeyDown}
        />

        {/* Right Reading Pane */}
        <ReadingPane
          displayedMessage={displayedMessage}
          isLoadingDetail={isLoadingDetail}
          onReplyMessage={onReplyMessage}
          onReplyAllMessage={onReplyAllMessage}
          onForwardMessage={onForwardMessage}
          onMobileBack={() => setMobileReadingOpen(false)}
          canWrite={canWriteCurrentMailbox}
        />
      </InboxLayout>

      <button type="button" className="wm-mobile-compose" onClick={onComposeClick} disabled={!canWriteCurrentMailbox}>
        <MailPlus aria-hidden="true" size={18} />{t("nav.newMessage")}
      </button>

      {bulkMoveOpen && <div className="wm-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBulkMoveOpen(false); }}>
        <section className="wm-bulk-move-dialog" role="dialog" aria-modal="true" aria-labelledby="wm-bulk-move-title">
          <h2 id="wm-bulk-move-title">{t("mail.moveToFolder")}</h2>
          <input autoFocus className="input-base" value={moveFolderQuery} onChange={(event) => setMoveFolderQuery(event.target.value)} placeholder={t("mail.searchFolders")} aria-label={t("mail.searchFolders")} />
          <div className="wm-bulk-folder-list">
            {mailboxes.filter((folder) => folder.id !== currentFolderId && folder.name.toLowerCase().includes(moveFolderQuery.toLowerCase())).map((folder) => <button key={folder.id} type="button" disabled={!canWriteCurrentMailbox} onClick={() => { void handleBulkMove(folder.id).then(() => setBulkMoveOpen(false)); }}>{folder.name}</button>)}
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => setBulkMoveOpen(false)}>{t("common.cancel")}</button>
        </section>
      </div>}

      <MenusAndDialogs>
        {flagMenu && (
          <div
            className="wm-context-menu"
            role="menu"
            style={getContextMenuStyle(flagMenu.x, flagMenu.y)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wm-context-empty">
              {flagMenu.messageIds.length > 1
                ? t("mail.flagMenuTitle", { count: flagMenu.messageIds.length })
                : t("mail.flagMenuTitleSingle")}
            </div>
            {FLAG_COLORS.map((color) => (
              <div
                key={color}
                className="wm-context-item"
                role="menuitem"
                onClick={() => void applyFlag(color)}
              >
                <span
                  style={{
                    display: "inline-block",
                    width: "10px",
                    height: "10px",
                    borderRadius: "50%",
                    backgroundColor: `var(--flag-${color})`,
                    marginRight: "8px",
                  }}
                />
                {flagLabel(color)}
              </div>
            ))}
            <div className="wm-context-separator" />
            <div
              className="wm-context-item"
              role="menuitem"
              onClick={() => void applyFlag(null)}
            >
              {t("mail.clearFlag")}
            </div>
          </div>
        )}

        {contextMenu && (
          <div
            ref={contextMenuRef}
            className={`wm-context-menu ${getContextMenuTop(contextMenu.y) > window.innerHeight - 420 ? "submenu-up" : ""}`}
            role="menu"
            style={getContextMenuStyle(contextMenu.x, contextMenu.y)}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="wm-context-item"
              role="menuitem"
              onClick={() => {
                onMarkRead(contextMenu.messageId, true);
                setContextMenu(null);
              }}
            >
              Open
            </div>

            {canWriteCurrentMailbox && (
              <>
                <div className="wm-context-separator" />

                <div
                  className="wm-context-item"
                  role="menuitem"
                  onClick={() => {
                    const ids = actionTargetIds(contextMenu.messageId);
                    const isRead = contextMenu.isUnread;
                    setContextMenu(null);
                    onMarkReadMany(ids, isRead);
                  }}
                >
                  {contextMenu.isUnread ? t("mail.markRead") : t("mail.markUnread")}
                  {selectedIds.length > 1 &&
                  selectedIds.includes(contextMenu.messageId)
                    ? ` (${selectedIds.length})`
                    : ""}
                </div>
              </>
            )}

            {canWriteCurrentMailbox && (
              <>
                <div className="wm-context-separator" />

                <div className="wm-context-submenu-wrap">
                  <div className="wm-context-item" role="menuitem">
                    {t("mail.moveToFolder")}
                  </div>
                  <div className="wm-context-submenu" role="menu">
                    {(() => {
                      const systemFolders = mailboxes.filter(
                        (f) => f.id !== currentFolderId && f.role !== "custom",
                      );
                      const personalFolders = mailboxes.filter(
                        (f) => f.id !== currentFolderId && f.role === "custom",
                      );

                      if (systemFolders.length + personalFolders.length === 0) {
                        return (
                          <div className="wm-context-empty">
                            No other folders
                          </div>
                        );
                      }

                      return (
                        <>
                          {systemFolders.length > 0 && (
                            <>
                              <div className="wm-context-empty">{t("mail.system")}</div>
                              {systemFolders.map((f) => (
                                <div
                                  key={f.id}
                                  className="wm-context-item"
                                  role="menuitem"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const ids = actionTargetIds(
                                      contextMenu.messageId,
                                    );
                                    setContextMenu(null);
                                    if (ids.length > 1) {
                                      onMoveMessages(ids, f.id);
                                    } else {
                                      onMoveMessage(ids[0], f.id);
                                    }
                                  }}
                                >
                                  {f.name}
                                </div>
                              ))}
                            </>
                          )}

                          {personalFolders.length > 0 && (
                            <>
                              {systemFolders.length > 0 && (
                                <div className="wm-context-separator" />
                              )}
                              <div className="wm-context-empty">{t("mail.personal")}</div>
                              {personalFolders.map((f) => (
                                <div
                                  key={f.id}
                                  className="wm-context-item"
                                  role="menuitem"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const ids = actionTargetIds(
                                      contextMenu.messageId,
                                    );
                                    setContextMenu(null);
                                    if (ids.length > 1) {
                                      onMoveMessages(ids, f.id);
                                    } else {
                                      onMoveMessage(ids[0], f.id);
                                    }
                                  }}
                                >
                                  {f.name}
                                </div>
                              ))}
                            </>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div className="wm-context-separator" />

                <div
                  className="wm-context-item"
                  role="menuitem"
                  onClick={() => {
                    const ids = actionTargetIds(contextMenu.messageId);
                    setContextMenu(null);
                    onDeleteMessages(ids, false);
                  }}
                >
                  {t("mail.moveToTrash")}
                </div>

                <div
                  className="wm-context-item danger"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    setConfirmState({
                      title: t("mail.deletePermanently"),
                      message: t("mail.deletePermanentlyConfirm"),
                      onConfirm: () => {
                        setConfirmState(null);
                        void onDeleteMessages(
                          actionTargetIds(contextMenu.messageId),
                          true,
                        );
                      },
                    });
                  }}
                >
                  {t("mail.deletePermanently")}
                </div>

                <div className="wm-context-separator" />

                <div className="wm-context-submenu-wrap">
                  <div className="wm-context-item" role="menuitem">
                    {t("mail.flag")}
                    {selectedIds.length > 1 &&
                    selectedIds.includes(contextMenu.messageId)
                      ? ` (${selectedIds.length})`
                      : ""}
                  </div>
                  <div className="wm-context-submenu" role="menu">
                    {FLAG_COLORS.map((color) => (
                      <div
                        key={color}
                        className="wm-context-item"
                        role="menuitem"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const ids = actionTargetIds(contextMenu.messageId);
                          setContextMenu(null);
                          void Promise.all(
                            ids.map((id) => onFlagMessage(id, color)),
                          ).then(clearSelection);
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            width: "10px",
                            height: "10px",
                            borderRadius: "50%",
                            backgroundColor: `var(--flag-${color})`,
                            marginRight: "8px",
                          }}
                        />
                        {flagLabel(color)}
                      </div>
                    ))}
                    <div className="wm-context-separator" />
                    <div
                      className="wm-context-item"
                      role="menuitem"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const ids = actionTargetIds(contextMenu.messageId);
                        setContextMenu(null);
                        void Promise.all(
                          ids.map((id) => onFlagMessage(id, null)),
                        ).then(clearSelection);
                      }}
                    >
                      {t("mail.clearFlag")}
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="wm-context-separator" />

            <div
              className="wm-context-item"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                void handlePrint();
              }}
            >
              Print
            </div>
          </div>
        )}
        <ConfirmDialog
          open={Boolean(confirmState)}
          title={confirmState?.title ?? ""}
          message={confirmState?.message ?? ""}
          tone={confirmState?.title === t("mail.deletePermanently") || confirmState?.title === t("mail.deleteFolder") ? "danger" : "default"}
          confirmLabel={
            confirmState?.title === t("mail.cannotMoveFolder") ||
            confirmState?.title.endsWith("failed")
              ? "OK"
              : t("common.confirm")
          }
          onConfirm={() => confirmState?.onConfirm()}
          onCancel={() => setConfirmState(null)}
        />
      </MenusAndDialogs>
    </div>
  );
};

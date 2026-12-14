import React, { useEffect, useState } from "react";
import { Paperclip } from "lucide-react";

import type { Mailbox, SharedMailboxGroup, EmailMessage } from "../types";
import { webmailClient } from "./WebmailApiClient";
import { ConfirmDialog } from "./common/ConfirmDialog";
import { InboxToolbar } from "./mail/InboxToolbar";
import { FolderSidebar } from "./mail/FolderSidebar";
import { MessageList } from "./mail/MessageList";
import { ReadingPane } from "./mail/ReadingPane";
import { InboxLayout } from "./mail/InboxLayout";
import { MenusAndDialogs } from "./mail/MenusAndDialogs";
import { useMessagePages } from "./mail/useMessagePages";
import { useI18n } from "../i18n";
import {
  clamp,
  clampSnippet,
  compareMailboxLabels,
  FLAG_COLORS,
  FLAG_LABELS,
  formatBytes,
  formatReceivedAt,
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
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState<string>("");
  const page = useMessagePages(currentMailboxId, currentFolderId, messages, searchQuery.trim());
  const listMessages = page.messages;
  const [selectedMessageId, setSelectedMessageId] = useState<string>(messages[0]?.id || "");

  // Multi-select: ids currently ticked, plus the anchor row for shift-click ranges.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionAnchor, setSelectionAnchor] = useState<number>(-1);

  const [detailMessage, setDetailMessage] = useState<EmailMessage | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);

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

  const currentMessage =
    listMessages.find((m) => m.id === selectedMessageId) || filteredMessages[0];

  const pad2 = (n: number) => String(n).padStart(2, "0");

  const getLocalDayKey = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };

  const getDateGroupLabel = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";

    const now = new Date();
    const todayKey = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    const yesterdayKey = `${y.getFullYear()}-${pad2(y.getMonth() + 1)}-${pad2(y.getDate())}`;

    const key = getLocalDayKey(iso);
    if (!key) return "";
    if (key === todayKey) return "Today";
    if (key === yesterdayKey) return "Yesterday";

    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "2-digit",
      year: "numeric",
    });
  };

  const dateGroupedMessages = filteredMessages.reduce<
    Array<{ key: string; label: string; items: EmailMessage[] }>
  >((acc, msg) => {
    const key = getLocalDayKey(msg.receivedAt);
    if (!key) {
      // Fallback: no grouping for invalid dates.
      acc.push({ key: "", label: "", items: [msg] });
      return acc;
    }

    const last = acc[acc.length - 1];
    if (last && last.key === key) {
      last.items.push(msg);
    } else {
      acc.push({ key, label: getDateGroupLabel(msg.receivedAt), items: [msg] });
    }
    return acc;
  }, []);

  const flagGroupedMessages = [
    ...FLAG_COLORS.map((color) => ({
      key: `flag-${color}`,
      label: `${FLAG_LABELS[color]} Flag`,
      items: filteredMessages.filter((msg) => msg.flagColor === color),
    })).filter((group) => group.items.length > 0),
    {
      key: "flag-none",
      label: "No Flag",
      items: filteredMessages.filter((msg) => !msg.flagColor),
    },
  ].filter((group) => group.items.length > 0);

  const groupedMessages = groupByFlag
    ? flagGroupedMessages
    : dateGroupedMessages;

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectRange = (fromIndex: number, toIndex: number) => {
    const start = Math.min(fromIndex, toIndex);
    const end = Math.max(fromIndex, toIndex);
    const ids = filteredMessages.slice(start, end + 1).map((m) => m.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const handleCheckboxClick = (
    index: number,
    id: string,
    e: React.MouseEvent,
  ) => {
    // Checkbox click: toggle selection by default (so you can multi-select without Ctrl).
    e.stopPropagation();
    if (e.shiftKey && selectionAnchor >= 0) {
      selectRange(selectionAnchor, index);
      return;
    }

    // If it's already selected, remove it; otherwise add it.
    toggleSelected(id);
    setSelectionAnchor(index);
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setSelectionAnchor(-1);
  };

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

  const allVisibleSelected =
    filteredMessages.length > 0 &&
    filteredMessages.every((m) => selectedIds.includes(m.id));

  const toggleSelectAllVisible = () => {
    setSelectedIds(allVisibleSelected ? [] : filteredMessages.map((m) => m.id));
    setSelectionAnchor(-1);
  };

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
      setDetailMessage(null);
    }
    await onDeleteMessages(selectedIds, permanent);
    clearSelection();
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

  useEffect(() => {
    // Reset selection when the current folder's first page arrives.
    // Reset selection + clear detail to avoid rendering stale detail while currentMessage is undefined.
    setSelectedMessageId("");
    setDetailMessage(null);
    setIsLoadingDetail(false);
    setContextMenu(null);
    setFlagMenu(null);
  }, [currentFolderId]);

  // If context menu is open, keep UX stable: don't accidentally show bulk UI
  // while the menu is being used.
  useEffect(() => {
    if (contextMenu) return;
  }, [contextMenu]);

  // Switching folders drops the selection entirely; a message refresh only drops ids
  // that no longer exist, so a bulk action is not cancelled by its own refresh.
  useEffect(() => {
    clearSelection();
  }, [currentFolderId]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => listMessages.some((m) => m.id === id));
      return next.length === prev.length ? prev : next;
    });
  }, [listMessages]);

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

  useEffect(() => {
    let cancelled = false;

    const loadDetail = async () => {
      if (!selectedMessageId) return;
      if (!currentMessage) return;

      setIsLoadingDetail(true);
      setDetailMessage(null);
      try {
        // The list endpoint intentionally omits message bodies; always hydrate the selected row.
        const d = await webmailClient.getMessageDetail(
          currentMessage.mailboxId,
          selectedMessageId,
        );
        if (!cancelled) setDetailMessage(d.data);
      } catch {
        if (!cancelled) setDetailMessage(currentMessage);
      } finally {
        if (!cancelled) setIsLoadingDetail(false);
      }
    };

    loadDetail();

    return () => {
      cancelled = true;
    };
  }, [selectedMessageId, currentMessage?.id, currentMessage?.mailboxId]);

  const displayedMessage = detailMessage ?? currentMessage;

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
      title: "Delete folder",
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
            onFolderChange(mailboxId, folder.id);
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
                  "Cannot move folder",
                  "Folder cannot be moved inside itself.",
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
                  "Folder move failed",
                  `Failed to move folder: ${err?.message ?? String(err)}`,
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
        onRefreshMessages={onRefreshMessages}
        onOpenRulesClick={onOpenRulesClick}
        canWriteCurrentMailbox={canWriteCurrentMailbox}
        selectedIds={selectedIds}
        displayedMessage={displayedMessage}
        handleBulkDelete={handleBulkDelete}
        onDeleteMessage={onDeleteMessage}
        onArchiveSelected={onArchiveSelected}
        onJunkSelected={onJunkSelected}
        openFlagMenu={openFlagMenu}
        handlePrint={handlePrint}
      />
      {/* 3-Column Layout: Folders Sidebar -> Message List -> Reading Pane */}
      <InboxLayout>
        {/* Left Sidebar */}
        <FolderSidebar>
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
              Folders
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
                  onFolderChange(mb.mailboxId ?? currentMailboxId, mb.id);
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
                        "Cannot move folder",
                        "Folder cannot be moved inside itself.",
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
                        "Folder move failed",
                        `Failed to move folder: ${err?.message ?? String(err)}`,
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
              <span>Personal Folders</span>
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
                      ? "Move personal folder"
                      : "Create personal folder"}
                  </h2>
                  <label>
                    Folder name
                    <input
                      autoFocus
                      value={newFolderName}
                      onChange={(event) => setNewFolderName(event.target.value)}
                    />
                  </label>
                  <label>
                    Parent folder
                    <select
                      value={newFolderParentId}
                      onChange={(event) =>
                        setNewFolderParentId(event.target.value)
                      }
                    >
                      <option value="">Top level</option>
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
                        Delete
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
                        Rename
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setFolderDialogOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!newFolderName.trim()}
                    >
                      {folderDialogFolderId ? "Move" : "Create"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {sharedMailboxGroups.length > 0 && (
            <div className="wm-nav-section">
              <div className="wm-nav-head">Shared Mailboxes</div>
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
                              onFolderChange(group.account.id, folder.id);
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
                                  onFolderChange(group.account.id, folder.id);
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
              {quotaBytes > 0 ? formatBytes(quotaBytes) : "Unlimited"})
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

        {/* Center Message List */}
        <MessageList style={{ width: listWidth, flex: `0 0 ${listWidth}px` }}>
          <div className="msg-search-bar">
            <button
              type="button"
              className={`btn ${groupByFlag ? "btn-primary" : "btn-secondary"}`}
              style={{
                padding: "6px 10px",
                fontSize: "12px",
                whiteSpace: "nowrap",
              }}
              onClick={() => setGroupByFlag((value) => !value)}
              title="Group messages by flag color"
            >
              Flags
            </button>
            <input
              type="checkbox"
              className="msg-select-box"
              title="Select all"
              checked={allVisibleSelected}
              onChange={toggleSelectAllVisible}
              onClick={(e) => e.stopPropagation()}
              aria-label="Select all messages"
            />
            {searchQuery.trim() && <span className="wm-search-scope">{t("mail.searchFolder")}</span>}
            <input
              className="input-base"
              type="text"
              placeholder="Search in mailbox..."
              style={{ padding: "6px 12px", fontSize: "14px", flex: 1 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search in mailbox"
            />
          </div>

          {false && (
            <div
              className="msg-bulk-bar"
              role="toolbar"
              aria-label="Bulk actions"
            >
              <span className="msg-bulk-count">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleBulkMarkRead(true)}
              >
                Mark read
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleBulkMarkRead(false)}
              >
                Mark unread
              </button>
              <select
                className="input-base"
                value=""
                onChange={(e) => handleBulkMove(e.target.value)}
                aria-label="Move selected to folder"
              >
                <option value="" disabled>
                  Move to…
                </option>
                {mailboxes
                  .filter((f) => f.id !== currentFolderId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.role !== "custom" ? f.name : `📁 ${f.name}`}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleBulkDelete(false)}
              >
                Move to Trash
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={clearSelection}
              >
                Clear
              </button>
            </div>
          )}

          <div style={{ flex: 1, overflowY: "auto" }} role="list">
            {page.error && <div role="alert" className="wm-state-error">{t("mail.messagesLoadError")}</div>}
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
                    <div className="wm-date-group">{group.label}</div>
                  )}

                  {group.items.map((msg) => (
                    <div
                      key={msg.id}
                      className={`msg-row ${selectedIds.includes(msg.id) ? "selected" : ""}`}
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
                        aria-label={`Select ${msg.from.email}`}
                      />
                      <div
                        role="listitem"
                        className={`msg-item ${selectedMessageId === msg.id ? "active" : ""} ${
                          msg.isUnread ? "unread" : ""
                        }`}
                        draggable={canWriteCurrentMailbox}
                        onDragStart={(e) => {
                          if (!canWriteCurrentMailbox) return;
                          e.dataTransfer.setData("text/plain", msg.id);
                        }}
                        onClick={() => {
                          setSelectedMessageId(msg.id);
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
                        <div className="msg-from">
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
                            {msg.from.email}
                          </span>
                          <span className="msg-time">
                            {formatReceivedAt(msg.receivedAt)}
                          </span>
                        </div>
                        <div
                          className="msg-subj"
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
                          className="msg-snippet"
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
          aria-label="Resize message list"
          aria-valuenow={listWidth}
          aria-valuemin={LIST_WIDTH_MIN}
          aria-valuemax={maxListWidth()}
          tabIndex={0}
          title="Drag to resize · double-click to reset"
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
          onForwardMessage={onForwardMessage}
        />
      </InboxLayout>

      <MenusAndDialogs>
        {flagMenu && (
          <div
            className="wm-context-menu"
            role="menu"
            style={getContextMenuStyle(flagMenu.x, flagMenu.y)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wm-context-empty">
              Flag{" "}
              {flagMenu.messageIds.length > 1
                ? `${flagMenu.messageIds.length} messages`
                : "message"}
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
                {FLAG_LABELS[color]}
              </div>
            ))}
            <div className="wm-context-separator" />
            <div
              className="wm-context-item"
              role="menuitem"
              onClick={() => void applyFlag(null)}
            >
              Clear Flag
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
                  Mark as {contextMenu.isUnread ? "Read" : "Unread"}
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
                    Move to Folder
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
                              <div className="wm-context-empty">System</div>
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
                              <div className="wm-context-empty">Personal</div>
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
                  Move to Trash
                </div>

                <div
                  className="wm-context-item danger"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    setConfirmState({
                      title: "Delete permanently",
                      message:
                        "Permanently delete this message? This cannot be undone.",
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
                  Delete Permanently
                </div>

                <div className="wm-context-separator" />

                <div className="wm-context-submenu-wrap">
                  <div className="wm-context-item" role="menuitem">
                    Flag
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
                        {FLAG_LABELS[color]}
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
                      Clear Flag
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
          tone={confirmState?.title.startsWith("Delete") ? "danger" : "default"}
          confirmLabel={
            confirmState?.title.startsWith("Cannot") ||
            confirmState?.title.endsWith("failed")
              ? "OK"
              : "Confirm"
          }
          onConfirm={() => confirmState?.onConfirm()}
          onCancel={() => setConfirmState(null)}
        />
      </MenusAndDialogs>
    </div>
  );
};

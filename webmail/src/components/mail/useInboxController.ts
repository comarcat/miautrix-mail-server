import React, { useEffect, useState } from "react";
import type { InboxViewProps } from "./types";
import type { InboxContextMenuState } from "./InboxMessageRows";
import { useMessagePages } from "./useMessagePages";
import { useInboxSelection } from "./useInboxSelection";
import { useSelectedMessageDetail } from "./useSelectedMessageDetail";
import { useI18n } from "../../i18n";
import { clamp, FLAG_COLORS, groupMessagesByDate, LIST_WIDTH_DEFAULT, LIST_WIDTH_MIN, LIST_WIDTH_KEY, maxListWidth, readStoredListWidth, type FlagColor } from "./helpers";

export function useInboxController(props: InboxViewProps) {
  const {
    mailboxes, sharedMailboxGroups, messages, onFolderChange, onRefreshMessages,
    currentFolderId, currentMailboxId, onDeleteMessage, onDeleteFolder,
    canManagePersonalFolders, getFolderMessageCount, onMarkReadMany,
    onMoveMessages, onDeleteMessages, onFlagMessage, canWriteCurrentMailbox,
    searchQuery: externalSearchQuery, onSearchQueryChange,
    messageFilter, onMessageFilterChange,
  } = props;
  const { t, language } = useI18n();
  const flagTranslationKeys: Record<FlagColor, "mail.flagColor.red" | "mail.flagColor.blue" | "mail.flagColor.green" | "mail.flagColor.orange" | "mail.flagColor.purple"> = {
    red: "mail.flagColor.red",
    blue: "mail.flagColor.blue",
    green: "mail.flagColor.green",
    orange: "mail.flagColor.orange",
    purple: "mail.flagColor.purple",
  };
  const flagLabel = (color: FlagColor) => t(flagTranslationKeys[color]);
  const [localSearchQuery, setLocalSearchQuery] = useState("");
  const searchQuery = externalSearchQuery ?? localSearchQuery;
  const setSearchQuery = onSearchQueryChange ?? setLocalSearchQuery;
  const [folderDrawerOpen, setFolderDrawerOpen] = useState(false);
  const [mobileReadingOpen, setMobileReadingOpen] = useState(false);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const page = useMessagePages(currentMailboxId, currentFolderId, messages, searchQuery.trim());
  const listMessages = page.messages.filter((message) => {
    if (messageFilter === "unread") return message.isUnread;
    if (messageFilter === "flagged") return Boolean(message.flagColor);
    return true;
  });
  const [selectedMessageId, setSelectedMessageId] = useState<string>(messages[0]?.id || "");

  // Multi-select: ids currently ticked, plus the anchor row for shift-click ranges.

  const [contextMenu, setContextMenu] = useState<InboxContextMenuState | null>(null);

  const [flagMenu, setFlagMenu] = useState<{
    x: number;
    y: number;
    messageIds: string[];
  } | null>(null);
  const [groupByFlag, setGroupByFlag] = useState(false);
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

  const contextMenuRef = React.useRef<HTMLDivElement | null>(null);
  const longPressTimer = React.useRef<number | null>(null);
  const suppressNextRowClick = React.useRef(false);

  // Message list column width, draggable via the splitter next to it.
  const [listWidth, setListWidth] = useState<number>(readStoredListWidth);
  const [listContainerWidth, setListContainerWidth] = useState(() => typeof window === "undefined" ? 1024 : window.innerWidth);
  const listWidthMax = maxListWidth(listContainerWidth);
  const [isResizingList, setIsResizingList] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LIST_WIDTH_KEY, String(listWidth));
    }
  }, [listWidth]);

  const onListContainerWidthChange = React.useCallback((width: number) => {
    setListContainerWidth(width);
    setListWidth((current) => clamp(current, LIST_WIDTH_MIN, maxListWidth(width)));
  }, [setListWidth]);

  const filteredMessages = listMessages;
  const { selectedIds, setSelectedIds, clearSelection, toggleSelectAll: toggleSelectAllVisible, handleCheckboxClick } = useInboxSelection(filteredMessages);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    void import("../../dev/mailScreenInitializer").then(({ subscribeMailScreenSeed }) => {
      if (cancelled) return;
      unsubscribe = subscribeMailScreenSeed((seed) => {
        if (seed.readerOpen !== undefined) setMobileReadingOpen(seed.readerOpen);
        if (seed.bulkMoveOpen !== undefined) setBulkMoveOpen(seed.bulkMoveOpen);
        if (seed.selectedIds) setSelectedIds(seed.selectedIds);
        if (seed.searchQuery !== undefined) setSearchQuery(seed.searchQuery);
      });
    });
    return () => { cancelled = true; unsubscribe?.(); };
  }, [setSearchQuery, setSelectedIds]);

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
        maxListWidth(listContainerWidth),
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
      setListWidth((w) => clamp(w - step, LIST_WIDTH_MIN, maxListWidth(listContainerWidth)));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setListWidth((w) => clamp(w + step, LIST_WIDTH_MIN, maxListWidth(listContainerWidth)));
    } else if (e.key === "Home") {
      e.preventDefault();
      setListWidth(clamp(LIST_WIDTH_DEFAULT, LIST_WIDTH_MIN, maxListWidth(listContainerWidth)));
    }
  };

  const resetListWidth = () => setListWidth(clamp(LIST_WIDTH_DEFAULT, LIST_WIDTH_MIN, maxListWidth(listContainerWidth)));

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

  const changeFolder = (mailboxId: string, folderId: string) => {
    setSearchQuery("");
    onMessageFilterChange?.(null);
    setFolderDrawerOpen(false);
    setMobileReadingOpen(false);
    setSelectedMessageId("");
    setContextMenu(null);
    setFlagMenu(null);
    clearSelection();
    onFolderChange(mailboxId, folderId);
  };

  const deleteFolderWithConfirm = async (folderId: string) => {
    if (!canManagePersonalFolders) return;
    const maybeCount = getFolderMessageCount?.(folderId);

    const hasMails = typeof maybeCount === "number" && maybeCount > 0;
    const label = hasMails
      ? t("mail.deleteFolderWithMessagesConfirm", { count: maybeCount })
      : t("mail.deleteFolderConfirm");

    setConfirmState({
      title: t("mail.deleteFolder"),
      message: label,
      onConfirm: () => {
        setConfirmState(null);
        void onDeleteFolder(folderId);
      },
    });
  };

  const handlePrint = () => {
    // Context-menu sets selectedMessageId + displayedMessage; scoped CSS in print mode
    // will ensure only the reading pane content is visible/printed.
    window.print();
  };

  return {
    ...props,
    t, language, flagLabel, searchQuery, setSearchQuery, folderDrawerOpen,
    setFolderDrawerOpen, mobileReadingOpen, setMobileReadingOpen, bulkMoveOpen,
    setBulkMoveOpen, page, listMessages, selectedMessageId, setSelectedMessageId,
    contextMenu, setContextMenu, flagMenu, setFlagMenu, groupByFlag, setGroupByFlag,
    confirmState, setConfirmState, showInfoDialog, contextMenuRef, longPressTimer,
    suppressNextRowClick, listWidth, setListWidth, isResizingList,
    selectedIds, setSelectedIds, clearSelection, toggleSelectAllVisible,
    handleCheckboxClick, filteredMessages, currentMessage, allFolders, currentFolder,
    unreadCount, dateGroupedMessages, flagGroupedMessages, groupedMessages,
    resizeStartRef, handleResizerPointerDown, handleResizerPointerMove, onListContainerWidthChange, resetListWidth, listWidthMax,
    handleResizerPointerUp, handleResizerKeyDown, actionTargetIds,
    allVisibleSelected, handleBulkMarkRead, handleBulkMove, handleBulkDelete,
    moveDisplayedToFolder, requestToolbarDelete, openFlagMenu, applyFlag,
    getContextMenuTop, getContextMenuStyle, detailMessage, isLoadingDetail,
    displayedMessage, refreshMessages, changeFolder, deleteFolderWithConfirm,
    handlePrint,
  };
}

export type InboxControllerModel = ReturnType<typeof useInboxController>;

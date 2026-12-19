import type { ReactNode } from "react";
import type { EmailMessage, Mailbox, SharedMailboxGroup } from "../../types";

export interface RegionProps {
  children: ReactNode;
}

export interface InboxViewProps {
  mobileInboxFilter?: "all" | "unread" | "attachments" | "flagged";
  onMobileInboxFilterChange?: (filter: "all" | "unread" | "attachments" | "flagged") => void;
  onMobileChromeVisibilityChange?: (hidden: boolean) => void;
  mailboxes: Mailbox[];
  sharedMailboxGroups: SharedMailboxGroup[];
  messages: EmailMessage[];
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  messageFilter?: "unread" | "flagged" | null;
  onMessageFilterChange?: (filter: "unread" | "flagged" | null) => void;
  hideFoldersSidebar?: boolean;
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
  onMoveMessage: (messageId: string, targetFolderId: string, targetMailboxId?: string) => void;
  onCreateFolder: (name: string, parentId?: string | null) => Promise<void>;
  onMoveFolder: (folderId: string, parentId: string | null) => Promise<void>;
  onRenameFolder: (folderId: string, name: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  folderError?: string | null;
  canManagePersonalFolders: boolean;
  getFolderMessageCount?: (folderId: string) => number | undefined;
  onMarkReadMany: (messageIds: string[], isRead: boolean) => Promise<void>;
  onMoveMessages: (messageIds: string[], targetFolderId: string) => Promise<void>;
  onDeleteMessages: (messageIds: string[], permanent?: boolean) => Promise<void>;
  onFlagMessage: (messageId: string, color: string | null) => Promise<void>;
  canWriteCurrentMailbox: boolean;
  quotaUsedBytes?: number;
  quotaBytes?: number;
}

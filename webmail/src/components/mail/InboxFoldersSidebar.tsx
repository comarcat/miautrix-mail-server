import { Fragment, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import type { Mailbox, SharedMailboxGroup } from "../../types";
import { useI18n } from "../../i18n";
import { FolderSidebar } from "./FolderSidebar";
import { formatBytes, sortCustomFolders, sortSystemFolders } from "./helpers";
import { shellIcons as icons } from "../ui/icons";

function folderIcon(role: string) {
  const Icon = role === "inbox" ? icons.inbox : role === "drafts" ? icons.drafts : role === "sent" ? icons.send : role === "archive" ? icons.archive : role === "junk" ? icons.security : role === "trash" ? icons.trash : icons.mail;
  return <Icon size={17} aria-hidden="true" />;
}

export interface InboxFoldersSidebarProps {
  mailboxes: Mailbox[];
  sharedMailboxGroups: SharedMailboxGroup[];
  currentMailboxId: string;
  currentFolderId: string;
  canWriteCurrentMailbox: boolean;
  canManagePersonalFolders: boolean;
  className?: string;
  folderError?: string | null;
  quotaUsedBytes?: number;
  quotaBytes?: number;
  afterInbox?: ReactNode;
  onSelectFolder: (mailboxId: string, folderId: string) => void;
  onMoveMessage: (messageId: string, targetFolderId: string, targetMailboxId?: string) => void;
  onMoveFolder: (folderId: string, parentId: string | null) => Promise<void>;
  onCreateFolder: (name: string, parentId?: string | null) => Promise<void>;
  onRenameFolder: (folderId: string, name: string) => Promise<void>;
  onDeleteFolderWithConfirm: (folderId: string) => void;
  showInfoDialog: (title: string, message: string) => void;
}

export function InboxFoldersSidebar({
  mailboxes,
  sharedMailboxGroups,
  currentMailboxId,
  currentFolderId,
  canWriteCurrentMailbox,
  canManagePersonalFolders,
  className = "",
  folderError,
  quotaUsedBytes = 0,
  quotaBytes = 0,
  afterInbox,
  onSelectFolder,
  onMoveMessage,
  onMoveFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolderWithConfirm,
  showInfoDialog,
}: InboxFoldersSidebarProps) {
  const { t } = useI18n();
  const [collapsedSharedMailboxIds, setCollapsedSharedMailboxIds] = useState<string[]>([]);
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [folderDialogFolderId, setFolderDialogFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderParentId, setNewFolderParentId] = useState("");
  const sortedSharedMailboxGroups = [...sharedMailboxGroups].sort((a, b) => (a.account.address || a.account.name || "").localeCompare(b.account.address || b.account.name || ""));
  const toggleSharedMailboxCollapsed = (mailboxId: string) => setCollapsedSharedMailboxIds((previous) => previous.includes(mailboxId) ? previous.filter((id) => id !== mailboxId) : [...previous, mailboxId]);
  const handleSharedMailboxHeaderKeyDown = (mailboxId: string, event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    toggleSharedMailboxCollapsed(mailboxId);
  };

  const renderCustomFolderLinks = (folders: Mailbox[], mailboxId: string, parentId: string | null = null, level = 0): ReactNode => sortCustomFolders(folders.filter((folder) => folder.role === "custom" && (folder.parentId ?? null) === parentId)).map((folder) => (
    <div key={folder.id} data-folder-id={folder.id}>
      <a
        className={`flex items-center justify-between rounded-md px-3 py-1 text-body-sm transition-colors hover:bg-light-surface-container dark:hover:bg-dark-surface-container ${currentMailboxId === mailboxId && currentFolderId === folder.id ? "bg-light-surface-container-highest font-semibold text-light-primary dark:bg-dark-surface-container-highest dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}
        href={`#${folder.id}`}
        draggable={canManagePersonalFolders}
        onDragStart={(event) => { if (!canManagePersonalFolders) return; event.dataTransfer.setData("application/x-miautrix-folder-id", folder.id); event.dataTransfer.effectAllowed = "move"; }}
        onClick={(event) => { event.preventDefault(); onSelectFolder(mailboxId, folder.id); }}
        onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); if (!canManagePersonalFolders) return; setFolderDialogFolderId(folder.id); setNewFolderName(folder.name); setNewFolderParentId(folder.parentId ?? ""); setFolderDialogOpen(true); }}
        onDragOver={(event) => { if (!canManagePersonalFolders) return; event.preventDefault(); event.stopPropagation(); event.currentTarget.classList.add("drag-over"); }}
        onDragLeave={(event) => { event.preventDefault(); event.stopPropagation(); event.currentTarget.classList.remove("drag-over"); }}
        onDrop={(event) => {
          if (!canManagePersonalFolders) return;
          event.preventDefault(); event.stopPropagation(); event.currentTarget.classList.remove("drag-over");
          const movedFolderId = event.dataTransfer.getData("application/x-miautrix-folder-id");
          if (movedFolderId) {
            if (movedFolderId === folder.id) { showInfoDialog(t("mail.cannotMoveFolder"), t("mail.folderCannotMoveInsideSelf")); return; }
            void onMoveFolder(movedFolderId, folder.id).catch((error) => showInfoDialog(t("mail.folderMoveFailed"), t("mail.folderMoveFailedDetail", { error: error?.message ?? String(error) })));
            return;
          }
          const messageId = event.dataTransfer.getData("text/plain");
          if (messageId) onMoveMessage(messageId, folder.id, mailboxId);
        }}
      >
        <div className="flex min-w-0 items-center gap-2 truncate" style={{ paddingLeft: `${level * 14}px` }}><span>{folderIcon("custom")}</span><span className="truncate">{folder.name}</span></div>
      </a>
      {renderCustomFolderLinks(folders, mailboxId, folder.id, level + 1)}
    </div>
  ));

  return <FolderSidebar className={className}>
    <div className="mb-2 flex flex-col gap-1">
      <div className="flex items-center gap-2 px-3 py-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.myMailbox")}</div>
      {sortSystemFolders(mailboxes.filter((folder) => folder.role !== "custom")).map((folder) => <Fragment key={folder.id}><a className={`flex items-center justify-between rounded-md px-3 py-1 text-body-md transition-colors hover:bg-light-surface-container dark:hover:bg-dark-surface-container ${currentFolderId === folder.id ? "bg-light-surface-container-highest font-label text-label-lg text-light-primary dark:bg-dark-surface-container-highest dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`} href={`#${folder.id}`} onClick={(event) => { event.preventDefault(); onSelectFolder(folder.mailboxId ?? currentMailboxId, folder.id); }} onDragOver={(event) => { if (!canWriteCurrentMailbox) return; event.preventDefault(); event.currentTarget.classList.add("bg-light-surface-container-high"); }} onDragLeave={(event) => event.currentTarget.classList.remove("bg-light-surface-container-high")} onDrop={(event) => {
        if (!canWriteCurrentMailbox) return;
        event.preventDefault(); event.currentTarget.classList.remove("drag-over");
        const movedFolderId = event.dataTransfer.getData("application/x-miautrix-folder-id");
        if (movedFolderId) {
          if (movedFolderId === folder.id) { showInfoDialog(t("mail.cannotMoveFolder"), t("mail.folderCannotMoveInsideSelf")); return; }
          void onMoveFolder(movedFolderId, folder.id).catch((error) => showInfoDialog(t("mail.folderMoveFailed"), t("mail.folderMoveFailedDetail", { error: error?.message ?? String(error) })));
          return;
        }
        const messageId = event.dataTransfer.getData("text/plain");
        if (messageId) onMoveMessage(messageId, folder.id);
      }}><span className="flex min-w-0 items-center gap-2 truncate"><span>{folderIcon(folder.role)}</span><span className="truncate">{folder.name}</span></span>{folder.unreadEmails > 0 && <span className="rounded-full bg-light-primary-container px-2 py-0.5 font-mono text-mono-sm text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">{folder.unreadEmails}</span>}</a>{folder.role === "inbox" ? afterInbox : null}</Fragment>)}
    </div>

    <div className="mb-2 flex flex-col gap-1">
      <div className="flex items-center gap-2 px-3 py-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant !flex !items-center !justify-between"><span>{t("mail.personalFolders")}</span><button type="button" className="rounded-md px-3 py-1 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container" aria-label={t("mail.createPersonalFolder")} disabled={!canManagePersonalFolders} onClick={(event) => { event.stopPropagation(); setFolderDialogFolderId(null); setNewFolderName(""); setNewFolderParentId(""); setFolderDialogOpen(true); }}>+</button></div>
      {renderCustomFolderLinks(mailboxes, mailboxes[0]?.mailboxId ?? currentMailboxId)}
      {folderError && !folderDialogOpen && <div role="alert" className="rounded-md bg-light-error-container p-3 text-body-sm text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container">{folderError}</div>}
      {folderDialogOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-light-primary/40 p-4" role="presentation"><form className="flex w-full max-w-md flex-col gap-4 rounded-xl bg-light-surface-container-lowest p-6 shadow-xl dark:bg-dark-surface-container-lowest" role="dialog" aria-modal="true" aria-labelledby="folder-dialog-title" onSubmit={async (event) => { event.preventDefault(); if (!newFolderName.trim()) return; try { if (folderDialogFolderId) await onMoveFolder(folderDialogFolderId, newFolderParentId || null); else await onCreateFolder(newFolderName.trim(), newFolderParentId || null); setFolderDialogOpen(false); } catch { /* Folder errors render next to the tree. */ } }}>
        <h2 id="folder-dialog-title" className="!text-title-lg !font-semibold">{folderDialogFolderId ? t("mail.movePersonalFolder") : t("mail.createPersonalFolder")}</h2>
        <label>{t("mail.folderName")}<input autoFocus value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} /></label>
        <label>{t("mail.parentFolder")}<select value={newFolderParentId} onChange={(event) => setNewFolderParentId(event.target.value)}><option value="">{t("mail.topLevel")}</option>{sortCustomFolders(mailboxes.filter((folder) => folder.role === "custom" && folder.id !== folderDialogFolderId)).map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label>
        {folderError && <div role="alert" className="rounded-md bg-light-error-container p-3 text-body-sm text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container">{folderError}</div>}
        <div className="flex flex-wrap justify-end gap-2">
          {folderDialogFolderId && <button type="button" className="rounded-md px-3 py-2 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container" onClick={() => { onDeleteFolderWithConfirm(folderDialogFolderId); setFolderDialogOpen(false); }}>{t("common.delete")}</button>}
          {folderDialogFolderId && <button type="button" className="rounded-md border border-light-outline-variant px-3 py-2 text-label-md dark:border-dark-outline-variant" disabled={!newFolderName.trim()} onClick={async () => { try { await onRenameFolder(folderDialogFolderId, newFolderName.trim()); setFolderDialogOpen(false); } catch { /* Folder errors render next to the tree. */ } }}>{t("common.rename")}</button>}
          <button type="button" className="rounded-md border border-light-outline-variant px-3 py-2 text-label-md dark:border-dark-outline-variant" onClick={() => setFolderDialogOpen(false)}>{t("common.cancel")}</button>
          <button type="submit" className="rounded-md bg-light-secondary px-3 py-2 text-label-md text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" disabled={!newFolderName.trim()}>{folderDialogFolderId ? t("common.move") : t("common.create")}</button>
        </div>
      </form></div>}
    </div>

    {sharedMailboxGroups.length > 0 && <div className="mb-2 flex flex-col gap-1">
      <div className="flex items-center gap-2 px-3 py-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.sharedMailboxes")}</div>
      {sortedSharedMailboxGroups.map((group) => {
        const systemFolders = sortSystemFolders(group.folders.filter((folder) => folder.role !== "custom"));
        const isCollapsed = collapsedSharedMailboxIds.includes(group.account.id);
        const label = group.account.address || group.account.name;
        return <div key={group.account.id}>
      <div className="flex h-8 cursor-pointer items-center justify-between gap-2 overflow-hidden whitespace-nowrap rounded-md px-3 text-body-sm text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container" role="button" tabIndex={0} aria-expanded={!isCollapsed} onClick={() => toggleSharedMailboxCollapsed(group.account.id)} onKeyDown={(event) => handleSharedMailboxHeaderKeyDown(group.account.id, event)}>
          <span className="flex min-w-0 items-center gap-2 truncate"><icons.group size={16}/><span className="truncate">{label}</span></span>{group.account.accessLevel === "read" ? <span className="flex shrink-0 items-center gap-1"><icons.lock size={14} aria-hidden="true"/><span className="sr-only">{t("mail.readOnly")}</span></span> : <span className="shrink-0 font-mono text-mono-sm">{group.folders.reduce((sum, folder) => sum + folder.unreadEmails, 0) || ""}</span>}
          </div>
          {!isCollapsed && <>
            {systemFolders.map((folder) => <a key={folder.id} className={`flex items-center justify-between rounded-md px-3 py-1 text-body-sm text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container ${currentMailboxId === group.account.id && currentFolderId === folder.id ? "bg-light-surface-container-highest font-semibold text-light-primary dark:bg-dark-surface-container-highest dark:text-dark-primary" : ""}`} href={`#${folder.id}`} onClick={(event) => { event.preventDefault(); onSelectFolder(group.account.id, folder.id); }}><div className="flex min-w-0 items-center gap-2 truncate"><span>{folderIcon(folder.role)}</span><span>{folder.name}</span></div>{folder.unreadEmails > 0 && <span className="rounded-full bg-light-primary-container px-2 py-0.5 font-mono text-mono-sm text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">{folder.unreadEmails}</span>}</a>)}
            {group.folders.filter((folder) => folder.role === "custom").map((folder) => <Fragment key={folder.id}><a className={`flex items-center justify-between rounded-md px-3 py-1 text-body-sm text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container ${currentMailboxId === group.account.id && currentFolderId === folder.id ? "bg-light-surface-container-highest font-semibold text-light-primary dark:bg-dark-surface-container-highest dark:text-dark-primary" : ""}`} href={`#${folder.id}`} onClick={(event) => { event.preventDefault(); onSelectFolder(group.account.id, folder.id); }}><div className="flex min-w-0 items-center gap-2 truncate"><span>{folderIcon("custom")}</span><span>{folder.name}</span></div>{folder.unreadEmails > 0 && <span className="rounded-full bg-light-primary-container px-2 py-0.5 font-mono text-mono-sm text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">{folder.unreadEmails}</span>}</a><div className="px-3 pb-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.sharedFolderReadOnlyHint")}</div></Fragment>)}
          </>}
        </div>;
      })}
    </div>}

    <div className="mb-5 flex flex-col gap-1 mt-auto !p-gutter-md">
      <div className="mb-gutter-xs text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.mailboxQuota", { used: formatBytes(quotaUsedBytes), total: quotaBytes > 0 ? formatBytes(quotaBytes) : t("mail.unlimited") })}</div>
      <div className="h-1.5 overflow-hidden rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"><div className="h-full bg-light-secondary dark:bg-dark-secondary" style={{ width: `${quotaBytes > 0 ? Math.min(100, Math.max(0, (quotaUsedBytes / quotaBytes) * 100)) : 0}%` }} /></div>
    </div>
  </FolderSidebar>;
}

import { Fragment, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import type { Mailbox, SharedMailboxGroup } from "../../types";
import { useI18n } from "../../i18n";
import { FolderSidebar } from "./FolderSidebar";
import { formatBytes, sortCustomFolders, sortSystemFolders } from "./helpers";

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
        className={`wm-nav-item ${currentMailboxId === mailboxId && currentFolderId === folder.id ? "active" : ""}`}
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
        <div className="wm-nav-icon" style={{ paddingLeft: `${20 + level * 14}px` }}><img src="/images/icons/webmail/inbox.png" alt="" /><span>{folder.name}</span></div>
      </a>
      {renderCustomFolderLinks(folders, mailboxId, folder.id, level + 1)}
    </div>
  ));

  return <FolderSidebar className={className}>
    <div className="wm-nav-section">
      <div className="wm-nav-head"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9" /></svg>{t("mail.myMailbox")}</div>
      {sortSystemFolders(mailboxes.filter((folder) => folder.role !== "custom")).map((folder) => <a key={folder.id} className={`wm-nav-item ${currentFolderId === folder.id ? "active" : ""}`} href={`#${folder.id}`} onClick={(event) => { event.preventDefault(); onSelectFolder(folder.mailboxId ?? currentMailboxId, folder.id); }} onDragOver={(event) => { if (!canWriteCurrentMailbox) return; event.preventDefault(); event.currentTarget.classList.add("drag-over"); }} onDragLeave={(event) => event.currentTarget.classList.remove("drag-over")} onDrop={(event) => {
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
      }}><div className="wm-nav-icon"><img src={`/images/icons/webmail/${folder.icon}`} alt="" /><span>{folder.name}</span></div>{folder.unreadEmails > 0 && <span className="badge">{folder.unreadEmails}</span>}</a>)}
    </div>

    <div className="wm-nav-section">
      <div className="wm-nav-head !flex !items-center !justify-between"><span>{t("mail.personalFolders")}</span><button type="button" className="btn btn-ghost" aria-label={t("mail.createPersonalFolder")} disabled={!canManagePersonalFolders} onClick={(event) => { event.stopPropagation(); setFolderDialogFolderId(null); setNewFolderName(""); setNewFolderParentId(""); setFolderDialogOpen(true); }}>+</button></div>
      {renderCustomFolderLinks(mailboxes, mailboxes[0]?.mailboxId ?? currentMailboxId)}
      {folderError && !folderDialogOpen && <div role="alert" className="wm-folder-error">{folderError}</div>}
      {folderDialogOpen && <div className="wm-dialog-backdrop" role="presentation"><form className="wm-folder-dialog" role="dialog" aria-modal="true" aria-labelledby="folder-dialog-title" onSubmit={async (event) => { event.preventDefault(); if (!newFolderName.trim()) return; try { if (folderDialogFolderId) await onMoveFolder(folderDialogFolderId, newFolderParentId || null); else await onCreateFolder(newFolderName.trim(), newFolderParentId || null); setFolderDialogOpen(false); } catch { /* Folder errors render next to the tree. */ } }}>
        <h2 id="folder-dialog-title" className="!text-title-lg !font-semibold">{folderDialogFolderId ? t("mail.movePersonalFolder") : t("mail.createPersonalFolder")}</h2>
        <label>{t("mail.folderName")}<input autoFocus value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} /></label>
        <label>{t("mail.parentFolder")}<select value={newFolderParentId} onChange={(event) => setNewFolderParentId(event.target.value)}><option value="">{t("mail.topLevel")}</option>{sortCustomFolders(mailboxes.filter((folder) => folder.role === "custom" && folder.id !== folderDialogFolderId)).map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label>
        {folderError && <div role="alert" className="wm-folder-error">{folderError}</div>}
        <div className="wm-folder-dialog-actions">
          {folderDialogFolderId && <button type="button" className="btn btn-ghost" onClick={() => { onDeleteFolderWithConfirm(folderDialogFolderId); setFolderDialogOpen(false); }}>{t("common.delete")}</button>}
          {folderDialogFolderId && <button type="button" className="btn btn-secondary" disabled={!newFolderName.trim()} onClick={async () => { try { await onRenameFolder(folderDialogFolderId, newFolderName.trim()); setFolderDialogOpen(false); } catch { /* Folder errors render next to the tree. */ } }}>{t("common.rename")}</button>}
          <button type="button" className="btn btn-secondary" onClick={() => setFolderDialogOpen(false)}>{t("common.cancel")}</button>
          <button type="submit" className="btn btn-primary" disabled={!newFolderName.trim()}>{folderDialogFolderId ? t("common.move") : t("common.create")}</button>
        </div>
      </form></div>}
    </div>

    {sharedMailboxGroups.length > 0 && <div className="wm-nav-section">
      <div className="wm-nav-head">{t("mail.sharedMailboxes")}</div>
      {sortedSharedMailboxGroups.map((group) => {
        const systemFolders = sortSystemFolders(group.folders.filter((folder) => folder.role !== "custom"));
        const isCollapsed = collapsedSharedMailboxIds.includes(group.account.id);
        const label = group.account.address || group.account.name;
        return <div key={group.account.id}>
          <div className="wm-nav-head wm-shared-mailbox-head" role="button" tabIndex={0} aria-expanded={!isCollapsed} onClick={() => toggleSharedMailboxCollapsed(group.account.id)} onKeyDown={(event) => handleSharedMailboxHeaderKeyDown(group.account.id, event)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={isCollapsed ? "-rotate-90" : ""}><polyline points="6 9 12 15 18 9" /></svg><span>{label}</span><span className="wm-access-badge">{group.account.accessLevel === "write" ? t("mail.readWrite") : t("mail.readOnly")}</span>
          </div>
          {!isCollapsed && <>
            {systemFolders.map((folder) => <a key={folder.id} className={`wm-nav-item ${currentMailboxId === group.account.id && currentFolderId === folder.id ? "active" : ""}`} href={`#${folder.id}`} onClick={(event) => { event.preventDefault(); onSelectFolder(group.account.id, folder.id); }}><div className="wm-nav-icon"><img src={`/images/icons/webmail/${folder.icon}`} alt="" /><span>{folder.name}</span></div>{folder.unreadEmails > 0 && <span className="badge">{folder.unreadEmails}</span>}</a>)}
            {group.folders.filter((folder) => folder.role === "custom").map((folder) => <Fragment key={folder.id}><a className={`wm-nav-item ${currentMailboxId === group.account.id && currentFolderId === folder.id ? "active" : ""}`} href={`#${folder.id}`} onClick={(event) => { event.preventDefault(); onSelectFolder(group.account.id, folder.id); }}><div className="wm-nav-icon"><img src="/images/icons/webmail/inbox.png" alt="" /><span>{folder.name}</span></div>{folder.unreadEmails > 0 && <span className="badge">{folder.unreadEmails}</span>}</a><div className="wm-folder-readonly-hint">{t("mail.sharedFolderReadOnlyHint")}</div></Fragment>)}
          </>}
        </div>;
      })}
    </div>}

    <div className="wm-nav-section mt-auto !p-gutter-md">
      <div className="mb-gutter-xs text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.mailboxQuota", { used: formatBytes(quotaUsedBytes), total: quotaBytes > 0 ? formatBytes(quotaBytes) : t("mail.unlimited") })}</div>
      <div className="h-1.5 overflow-hidden rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"><div className="h-full bg-light-secondary dark:bg-dark-secondary" style={{ width: `${quotaBytes > 0 ? Math.min(100, Math.max(0, (quotaUsedBytes / quotaBytes) * 100)) : 0}%` }} /></div>
    </div>
  </FolderSidebar>;
}

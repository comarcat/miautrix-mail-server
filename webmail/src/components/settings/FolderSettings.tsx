import { useEffect, useState, type ReactElement } from "react";
import type { Mailbox } from "../../types";
import { useI18n } from "../../i18n";
import { webmailClient } from "../WebmailApiClient";
import { ConfirmDialog } from "../ui";

type Props = { mailboxId: string };
const systemRoles = new Set(["inbox", "sent", "drafts", "archive", "junk", "trash"]);

export function FolderSettings({ mailboxId }: Props) {
  const { t } = useI18n();
  const [folders, setFolders] = useState<Mailbox[]>([]);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Mailbox | null>(null);
  const [error, setError] = useState("");

  const refresh = async () => {
    if (mailboxId) setFolders((await webmailClient.getFolders(mailboxId)).data);
  };
  useEffect(() => {
    let active = true;
    if (mailboxId) void webmailClient.getFolders(mailboxId).then(result => { if (active) setFolders(result.data); }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : t("settings.folderError")); });
    return () => { active = false; };
  }, [mailboxId, t]);
  const act = async (operation: () => Promise<unknown>) => {
    try { setError(""); await operation(); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : t("settings.folderError")); }
  };
  const renderTree = (parent: string | null, depth = 0): ReactElement[] => folders.filter(f => (f.parentId ?? null) === parent).map(folder => {
    const locked = systemRoles.has(folder.role);
    return <div key={folder.id}>
      <div className="settings-folder-row" style={{ paddingInlineStart: 12 + depth * 22 }}>
        {editingId === folder.id ? <form onSubmit={e => { e.preventDefault(); void act(() => webmailClient.renameFolder(mailboxId, folder.id, editingName)).then(() => setEditingId(null)); }}>
          <input aria-label={t("settings.folderName")} className="input-base" value={editingName} onChange={e => setEditingName(e.target.value)} autoFocus />
          <button className="btn btn-primary" type="submit">{t("settings.save")}</button>
          <button className="btn btn-secondary" type="button" onClick={() => setEditingId(null)}>{t("settings.cancel")}</button>
        </form> : <><span>{folder.name}</span><span>{folder.unreadEmails}/{folder.totalEmails}</span>{!locked && <div>
          <button className="btn btn-secondary" type="button" onClick={() => { setEditingId(folder.id); setEditingName(folder.name); }}>{t("settings.rename")}</button>
          <select aria-label={t("settings.moveFolder", { name: folder.name })} value={folder.parentId ?? ""} onChange={e => void act(() => webmailClient.updateFolderParent(mailboxId, folder.id, e.target.value || null))}>
            <option value="">{t("settings.rootFolder")}</option>{folders.filter(f => f.id !== folder.id && !systemRoles.has(f.role)).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <button className="btn btn-secondary" type="button" onClick={() => setDeleteTarget(folder)}>{t("settings.delete")}</button>
        </div>}</>}
      </div>{renderTree(folder.id, depth + 1)}
    </div>;
  });
  const roleLabel = { inbox: "settings.folderInbox", sent: "settings.folderSent", drafts: "settings.folderDrafts", archive: "settings.folderArchive", junk: "settings.folderSpam", trash: "settings.folderTrash" } as const;
  return <section className="card" aria-labelledby="folder-settings-title">
    <h2 id="folder-settings-title">{t("settings.folders")}</h2>
    {error && <p role="alert">{error}</p>}
    {folders.filter(f => systemRoles.has(f.role)).map(f => <div className="settings-folder-row" key={f.id}><span>{t(roleLabel[f.role as keyof typeof roleLabel])}</span><span>{f.unreadEmails}/{f.totalEmails}</span><span aria-label={t("settings.locked")}>🔒</span></div>)}
    {renderTree(null)}
    <form className="settings-create-folder" onSubmit={e => { e.preventDefault(); void act(() => webmailClient.createFolder(mailboxId, name.trim(), parentId || null)).then(() => setName("")); }}>
      <label>{t("settings.newFolder")}<input className="input-base" value={name} onChange={e => setName(e.target.value)} required /></label>
      <label>{t("settings.parentFolder")}<select className="input-base" value={parentId} onChange={e => setParentId(e.target.value)}><option value="">{t("settings.rootFolder")}</option>{folders.filter(f => !systemRoles.has(f.role)).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
      <button className="btn btn-primary" type="submit">{t("settings.createFolder")}</button>
    </form>
    <ConfirmDialog open={!!deleteTarget} title={t("settings.deleteFolder")} message={t("settings.deleteFolderConfirm", { name: deleteTarget?.name ?? "" })} tone="danger" onCancel={() => setDeleteTarget(null)} onConfirm={() => { if (deleteTarget) void act(() => webmailClient.deleteFolder(mailboxId, deleteTarget.id)); setDeleteTarget(null); }} />
  </section>;
}

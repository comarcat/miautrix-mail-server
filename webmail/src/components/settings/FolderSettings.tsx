import { useEffect, useState, type ReactElement } from "react";
import { Archive, ChevronRight, Folder, FolderOpen, FolderPlus, Inbox, LockKeyhole, Pencil, Save, Send, Trash2, X } from "lucide-react";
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
  const [showCreate, setShowCreate] = useState(false);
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
  const roleNames = {
    inbox: "settings.folderInbox", sent: "settings.folderSent", drafts: "settings.folderDrafts",
    archive: "settings.folderArchive", junk: "settings.folderSpam", trash: "settings.folderTrash",
  } as const;
  const roleIcons = { inbox: Inbox, sent: Send, drafts: Folder, archive: Archive, junk: Folder, trash: Trash2 } as const;
  const renderTree = (parent: string | null, depth = 0): ReactElement[] => folders
    .filter(folder => !systemRoles.has(folder.role) && (folder.parentId ?? null) === parent)
    .map(folder => <div key={folder.id}>
      <div className={`group flex min-h-14 items-center justify-between gap-gutter-md border-b border-light-outline-variant px-gutter-lg py-gutter-sm dark:border-dark-outline-variant ${depth ? "bg-light-surface-container-low/50 dark:bg-dark-surface-container-low/50" : "bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest"}`} style={{ paddingInlineStart: `${depth * 32 + 24}px` }}>
        <div className="flex min-w-0 flex-1 items-center gap-gutter-sm">
          {depth > 0 && <ChevronRight className="size-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" />}
          {depth === 0 ? <FolderOpen className="size-5 shrink-0 text-light-primary dark:text-dark-primary" aria-hidden="true" /> : <Folder className="size-5 shrink-0 text-light-secondary dark:text-dark-secondary" aria-hidden="true" />}
          {editingId === folder.id ? <form className="flex min-w-0 flex-1 items-center gap-gutter-sm" onSubmit={event => { event.preventDefault(); void act(() => webmailClient.renameFolder(mailboxId, folder.id, editingName)).then(() => setEditingId(null)); }}>
            <input autoFocus aria-label={t("settings.folderName")} className="min-w-0 flex-1 rounded border border-light-primary bg-light-surface-container-lowest px-gutter-sm py-gutter-xs text-body-md text-light-on-surface focus:ring-1 focus:ring-light-primary dark:border-dark-primary dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" value={editingName} onChange={event => setEditingName(event.target.value)} />
            <button className="inline-flex min-h-11 items-center gap-1 rounded bg-light-secondary px-gutter-md text-label-sm text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" type="submit"><Save className="size-4" />{t("settings.save")}</button>
            <button className="inline-flex min-h-11 items-center gap-1 rounded border border-light-outline-variant px-gutter-md text-label-sm dark:border-dark-outline-variant" type="button" onClick={() => setEditingId(null)}><X className="size-4" />{t("settings.cancel")}</button>
          </form> : <><span className="truncate font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{folder.name}</span><span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">{folder.totalEmails}</span></>}
        </div>
        {editingId !== folder.id && <div className="flex shrink-0 items-center gap-gutter-xs opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <button aria-label={`${t("settings.rename")} ${folder.name}`} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded px-gutter-sm text-light-on-surface-variant hover:bg-light-surface-container-low dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-low" type="button" onClick={() => { setEditingId(folder.id); setEditingName(folder.name); }}><Pencil className="size-4" /></button>
          <label className="sr-only" htmlFor={`parent-${folder.id}`}>{t("settings.moveFolder", { name: folder.name })}</label>
          <select id={`parent-${folder.id}`} aria-label={t("settings.moveFolder", { name: folder.name })} className="max-w-36 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs text-body-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={folder.parentId ?? ""} onChange={event => void act(() => webmailClient.updateFolderParent(mailboxId, folder.id, event.target.value || null))}>
            <option value="">{t("settings.rootFolder")}</option>{folders.filter(item => item.id !== folder.id && !systemRoles.has(item.role)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <button aria-label={`${t("settings.delete")} ${folder.name}`} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded px-gutter-sm text-light-error hover:bg-light-error-container/40 dark:text-dark-error dark:hover:bg-dark-error-container/40" type="button" onClick={() => setDeleteTarget(folder)}><Trash2 className="size-4" /></button>
        </div>}
      </div>
      {renderTree(folder.id, depth + 1)}
    </div>);

  return <main className="min-w-0 bg-light-surface-container-lowest p-gutter-xl text-light-on-surface dark:bg-dark-surface-container-lowest dark:text-dark-on-surface">
    <div className="mx-auto flex max-w-4xl flex-col gap-gutter-xl">
      <div className="flex flex-wrap items-start justify-between gap-gutter-lg">
        <div><h1 className="font-headline text-headline-md text-light-primary dark:text-dark-primary">{t("settings.folders")}</h1><p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.folderDescription")}</p></div>
        <button type="button" className="inline-flex min-h-11 items-center gap-gutter-xs rounded bg-light-secondary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-secondary hover:opacity-90 dark:bg-dark-secondary dark:text-dark-on-secondary" onClick={() => setShowCreate(value => !value)}><FolderPlus className="size-5" />{t("settings.createFolder")}</button>
      </div>
      {error && <div role="alert" className="rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md text-light-on-error-container dark:border-dark-error/40 dark:bg-dark-error-container/40 dark:text-dark-error">{error}</div>}
      {showCreate && <form className="flex flex-wrap items-end gap-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-low" onSubmit={event => { event.preventDefault(); void act(() => webmailClient.createFolder(mailboxId, name.trim(), parentId || null)).then(() => { setName(""); setParentId(""); setShowCreate(false); }); }}>
        <label className="grid min-w-48 flex-1 gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.newFolder")}<input className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm text-body-md text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" value={name} onChange={event => setName(event.target.value)} required /></label>
        <label className="grid min-w-48 flex-1 gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.parentFolder")}<select className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={parentId} onChange={event => setParentId(event.target.value)}><option value="">{t("settings.rootFolder")}</option>{folders.filter(folder => !systemRoles.has(folder.role)).map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label>
        <button className="inline-flex min-h-11 items-center rounded bg-light-secondary px-gutter-lg text-label-md text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" type="submit">{t("settings.createFolder")}</button>
      </form>}
      <section className="flex flex-col gap-gutter-sm" aria-labelledby="system-folders-title">
        <h2 id="system-folders-title" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.systemFolders")}</h2>
        <div className="divide-y divide-light-outline-variant rounded-md border border-light-outline-variant bg-light-surface-container-low dark:divide-dark-outline-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low">
          {folders.filter(folder => systemRoles.has(folder.role)).map(folder => {
            const Icon = roleIcons[folder.role as keyof typeof roleIcons];
            return <div key={folder.id} className="flex min-h-14 items-center justify-between gap-gutter-md px-gutter-lg py-gutter-sm"><div className="flex min-w-0 items-center gap-gutter-sm"><Icon className="size-5 shrink-0 text-light-primary dark:text-dark-primary" aria-hidden="true" /><span className="truncate font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{t(roleNames[folder.role as keyof typeof roleNames])}</span><LockKeyhole className="size-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-label={t("settings.locked")} /></div><span className="shrink-0 font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">{folder.totalEmails}</span></div>;
          })}
        </div>
      </section>
      <section className="flex flex-col gap-gutter-sm" aria-labelledby="personal-folders-title">
        <h2 id="personal-folders-title" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.personalFolders")}</h2>
        <div className="divide-y divide-light-outline-variant rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:divide-dark-outline-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">{renderTree(null)}</div>
      </section>
      <ConfirmDialog open={!!deleteTarget} title={t("settings.deleteFolder")} message={t("settings.deleteFolderConfirm", { name: deleteTarget?.name ?? "" })} tone="danger" onCancel={() => setDeleteTarget(null)} onConfirm={() => { if (deleteTarget) void act(() => webmailClient.deleteFolder(mailboxId, deleteTarget.id)); setDeleteTarget(null); }} />
    </div>
  </main>;
}

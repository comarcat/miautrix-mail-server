import { useMemo, useState } from "react";
import type { Mailbox } from "../../types";
import { useI18n } from "../../i18n";
import { BottomSheet } from "../ui/BottomSheet";
import { mailIcons as icons } from "../ui/icons";

export function BulkMoveDialog({ folders, currentFolderId, canWrite, onMove, onClose }: { folders: Mailbox[]; currentFolderId: string; canWrite: boolean; onMove: (folderId: string) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n(); const [query, setQuery] = useState("");
  const ordered = useMemo(() => [...folders].sort((a, b) => {
    const rank = (folder: Mailbox) => folder.role === "inbox" ? 0 : folder.role === "archive" ? 1 : folder.name === "Clientes" ? 2 : folder.parentId === "folder-clients" ? 3 : folder.name === "Proyectos" ? 4 : folder.name === "Spam" || folder.role === "junk" ? 5 : folder.role === "trash" ? 6 : folder.name === "Infraestructura" ? 7 : 8;
    return rank(a) - rank(b) || a.name.localeCompare(b.name, "es");
  }), [folders]);
  const visible = ordered.filter((folder) => folder.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const iconFor = (role: string) => role === "inbox" ? icons.inbox : role === "archive" ? icons.archive : role === "trash" ? icons.delete : role === "junk" ? icons.junk : icons.folder;
  return <BottomSheet open title={t("mail.moveToFolder")} onClose={onClose}>
    <div className="flex max-h-[min(72vh,680px)] flex-col gap-gutter-md p-gutter-lg">
      <div className="mx-auto h-1 w-10 rounded-full bg-light-outline-variant" aria-hidden="true"/>
      <label className="flex items-center gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-xs dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><icons.search size={18} aria-hidden="true"/><input autoFocus type="search" className="min-w-0 flex-1 border-0 bg-transparent p-0 font-body text-body-md text-light-on-surface outline-none focus:ring-0 dark:text-dark-on-surface" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("mail.searchFolders")} aria-label={t("mail.searchFolders")}/></label>
      <ul className="flex min-h-0 flex-col gap-gutter-xs overflow-y-auto">{visible.map((folder) => { const FolderIcon = iconFor(folder.role); const current = folder.id === currentFolderId; const nested = Boolean(folder.parentId); return <li key={folder.id}><button type="button" disabled={!canWrite || current} onClick={() => { void onMove(folder.id).then(onClose); }} className={`flex min-h-10 w-full items-center justify-between gap-gutter-sm rounded px-gutter-md py-gutter-sm text-left ${nested ? "ml-gutter-xl w-[calc(100%-24px)]" : ""} ${current ? "cursor-not-allowed bg-light-surface-container-low text-light-on-surface-variant opacity-70" : "text-light-on-surface hover:bg-light-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container-low"}`}><span className="flex items-center gap-gutter-sm"><FolderIcon size={18} className="text-light-on-surface-variant dark:text-dark-on-surface-variant"/>{folder.name}</span>{current && <span className="rounded bg-light-surface-container px-gutter-sm py-0.5 font-label text-label-sm">{t("mail.currentFolder")}</span>}</button></li>; })}{visible.length === 0 && <li className="p-gutter-lg text-center text-body-sm text-light-on-surface-variant">{t("mail.noOtherFolders")}</li>}</ul>
      <button type="button" className="hidden self-end rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-md md:inline-flex dark:border-dark-outline-variant" onClick={onClose}>{t("common.cancel")}</button>
    </div>
  </BottomSheet>;
}

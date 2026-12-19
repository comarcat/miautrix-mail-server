import { useState } from "react";
import type { Mailbox } from "../../types";
import { useI18n } from "../../i18n";
import { Dialog } from "../ui/Dialog";
import { mailIcons as icons } from "../ui/icons";

export function BulkMoveDialog({ folders, currentFolderId, canWrite, onMove, onClose }: { folders: Mailbox[]; currentFolderId: string; canWrite: boolean; onMove: (folderId: string) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n(); const [query, setQuery] = useState("");
  const matchingFolders = folders.filter((folder) => folder.id !== currentFolderId && folder.name.toLowerCase().includes(query.toLowerCase()));
  const Icon = (role: string) => role === "inbox" ? icons.inbox : role === "archive" ? icons.archive : role === "trash" ? icons.delete : icons.folder;
  return <Dialog open title={t("mail.moveToFolder")} onClose={onClose} className="ui-bottom-sheet-dialog" initialFocus="first-control">
    <div className="flex max-h-[min(72vh,680px)] flex-col gap-3 p-4 md:w-[420px]">
      <label className="flex items-center gap-2 rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-2 dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><icons.search size={17} aria-hidden="true"/><input autoFocus className="min-w-0 flex-1 bg-transparent text-body-md outline-none" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("mail.searchFolders")} aria-label={t("mail.searchFolders")}/><button type="button" aria-label={t("common.close")} className="md:hidden" onClick={onClose}><icons.close size={17}/></button></label>
      <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto">{matchingFolders.map((folder) => { const FolderIcon = Icon(folder.role); return <li key={folder.id}><button type="button" disabled={!canWrite} onClick={() => { void onMove(folder.id).then(onClose); }} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-body-md text-light-on-surface hover:bg-light-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container-low disabled:opacity-40"><FolderIcon size={18} className="text-light-on-surface-variant dark:text-dark-on-surface-variant"/>{folder.name}</button></li>; })}{matchingFolders.length === 0 && <li className="p-4 text-center text-body-sm text-light-on-surface-variant">{t("mail.noOtherFolders")}</li>}</ul>
      <button type="button" className="hidden self-end rounded-md border border-light-outline-variant px-4 py-2 text-label-md md:inline-flex dark:border-dark-outline-variant" onClick={onClose}>{t("common.cancel")}</button>
    </div>
  </Dialog>;
}

import { useState } from "react";
import type { Mailbox } from "../../types";
import { useI18n } from "../../i18n";

export function BulkMoveDialog({
  folders,
  currentFolderId,
  canWrite,
  onMove,
  onClose,
}: {
  folders: Mailbox[];
  currentFolderId: string;
  canWrite: boolean;
  onMove: (folderId: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const matchingFolders = folders.filter((folder) =>
    folder.id !== currentFolderId && folder.name.toLowerCase().includes(query.toLowerCase()),
  );

  return <div className="wm-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="wm-bulk-move-dialog" role="dialog" aria-modal="true" aria-labelledby="wm-bulk-move-title">
      <h2 id="wm-bulk-move-title" className="!text-title-lg !font-semibold">{t("mail.moveToFolder")}</h2>
      <input autoFocus className="input-base" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("mail.searchFolders")} aria-label={t("mail.searchFolders")} />
      <div className="wm-bulk-folder-list">
        {matchingFolders.map((folder) => <button key={folder.id} type="button" disabled={!canWrite} onClick={() => { void onMove(folder.id).then(onClose); }}>{folder.name}</button>)}
      </div>
      <button type="button" className="btn btn-secondary" onClick={onClose}>{t("common.cancel")}</button>
    </section>
  </div>;
}

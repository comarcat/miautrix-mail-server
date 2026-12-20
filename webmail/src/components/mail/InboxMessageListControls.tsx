import { useI18n } from "../../i18n";
export type InboxFilter = "all" | "unread" | "attachments" | "flagged";
export function InboxMessageListControls({ selectedIds, canWrite, onArchive, onMarkReadMany, onMove, onFlag, onDelete, onClearSelection }: {
  folderTitle: string; unreadCount: number; folderDrawerOpen: boolean; onToggleFolders: () => void; groupByFlag: boolean; onToggleGroupByFlag: () => void; allVisibleSelected: boolean;
  searchQuery: string; onSearchChange: (query: string) => void; selectedIds: string[]; canWrite: boolean; onArchive: () => void; onMarkReadMany: (isRead: boolean) => void;
  onMove: () => void; onFlag: () => void; onDelete: () => void; onClearSelection: () => void;
}) {
  const { t } = useI18n();
  return <>
    {selectedIds.length > 0 && <span className="sr-only" aria-live="polite">{t("mail.selectedCount", { count: selectedIds.length })}</span>}
    {selectedIds.length > 0 && <nav className="hidden min-h-12 items-center gap-2 border-b border-light-outline-variant bg-light-surface-container-low px-4 py-2 dark:border-dark-outline-variant dark:bg-dark-surface-container-low desk:flex" role="toolbar" aria-label={t("mail.bulkActions")}><span className="mr-auto font-label text-label-sm">{t("mail.selectedCount", { count: selectedIds.length })}</span><button type="button" className="rounded-md px-3 py-2 text-label-sm hover:bg-light-surface-container" disabled={!canWrite} onClick={onArchive}>{t("mail.archive")}</button><button type="button" className="rounded-md px-3 py-2 text-label-sm hover:bg-light-surface-container" disabled={!canWrite} onClick={() => onMarkReadMany(true)}>{t("mail.markRead")}</button><button type="button" className="rounded-md px-3 py-2 text-label-sm hover:bg-light-surface-container" disabled={!canWrite} onClick={onMove}>{t("mail.moveToFolder")}</button><button type="button" className="rounded-md px-3 py-2 text-label-sm hover:bg-light-surface-container" disabled={!canWrite} onClick={onFlag}>{t("mail.flag")}</button><button type="button" className="rounded-md px-3 py-2 text-label-sm hover:bg-light-surface-container" disabled={!canWrite} onClick={onDelete}>{t("mail.delete")}</button><button type="button" className="rounded-md px-3 py-2 text-label-sm" onClick={onClearSelection}>{t("common.clear")}</button></nav>}
  </>;
}

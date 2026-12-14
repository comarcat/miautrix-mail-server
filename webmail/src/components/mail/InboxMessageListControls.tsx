import { Menu, X } from "lucide-react";
import { useI18n } from "../../i18n";

export function InboxMessageListControls({
  folderTitle,
  unreadCount,
  folderDrawerOpen,
  onToggleFolders,
  groupByFlag,
  onToggleGroupByFlag,
  allVisibleSelected,
  onToggleSelectAll,
  searchQuery,
  onSearchChange,
  selectedIds,
  canWrite,
  onArchive,
  onMarkReadMany,
  onMove,
  onFlag,
  onDelete,
  onClearSelection,
}: {
  folderTitle: string;
  unreadCount: number;
  folderDrawerOpen: boolean;
  onToggleFolders: () => void;
  groupByFlag: boolean;
  onToggleGroupByFlag: () => void;
  allVisibleSelected: boolean;
  onToggleSelectAll: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedIds: string[];
  canWrite: boolean;
  onArchive: () => void;
  onMarkReadMany: (isRead: boolean) => void;
  onMove: () => void;
  onFlag: () => void;
  onDelete: () => void;
  onClearSelection: () => void;
}) {
  const { t } = useI18n();
  const folderToggleLabel = folderDrawerOpen ? t("mail.closeFolders") : t("mail.openFolders");

  return <>
    <div className="wm-mobile-inbox-heading flex items-center gap-gutter-sm px-gutter-md">
      <button type="button" className="btn btn-secondary mobile-folder-toggle" aria-label={folderToggleLabel} onClick={onToggleFolders}>
        {folderDrawerOpen ? <X size={18} /> : <Menu size={18} />}
      </button>
      <div className="wm-mobile-inbox-title flex min-w-0 items-center gap-gutter-sm">
        <h1 className="!m-0 !truncate !font-headline !text-title-lg !font-semibold !text-light-primary dark:!text-dark-primary">{folderTitle}</h1>
        {unreadCount > 0 && <span className="wm-mobile-unread-count">{unreadCount}</span>}
      </div>
    </div>
    <div className="msg-search-bar flex items-center gap-gutter-sm px-gutter-md py-gutter-sm">
      <button type="button" className="btn btn-secondary wm-desktop-folder-toggle" aria-label={folderToggleLabel} onClick={onToggleFolders}>
        {folderDrawerOpen ? <X size={18} /> : <Menu size={18} />}
      </button>
      <button type="button" className={`btn ${groupByFlag ? "btn-primary" : "btn-secondary"}`} onClick={onToggleGroupByFlag} title={t("mail.groupByFlag")}>
        {t("mail.flags")}
      </button>
      <input type="checkbox" className="msg-select-box" title={t("mail.selectAll")} checked={allVisibleSelected} onChange={onToggleSelectAll} onClick={(event) => event.stopPropagation()} aria-label={t("mail.selectAll")} />
      {searchQuery.trim() && <span className="wm-search-scope">{t("mail.searchFolder")}</span>}
      <input className="input-base min-w-0 flex-1" type="search" placeholder={t("mail.searchMailbox")} value={searchQuery} onChange={(event) => onSearchChange(event.target.value)} aria-label={t("mail.searchMailbox")} />
    </div>
    {selectedIds.length > 0 && <div className="msg-bulk-bar flex flex-wrap items-center gap-gutter-sm px-gutter-md py-gutter-sm" role="toolbar" aria-label={t("mail.bulkActions")}>
      <span className="msg-bulk-count">{t("mail.selectedCount", { count: selectedIds.length })}</span>
      <button type="button" className="btn btn-secondary" disabled={!canWrite} onClick={onArchive}>{t("mail.archive")}</button>
      <button type="button" className="btn btn-secondary" disabled={!canWrite} onClick={() => onMarkReadMany(true)}>{t("mail.markRead")}</button>
      <button type="button" className="btn btn-secondary" disabled={!canWrite} onClick={() => onMarkReadMany(false)}>{t("mail.markUnread")}</button>
      <button type="button" className="btn btn-secondary" disabled={!canWrite} onClick={onMove}>{t("mail.moveToFolder")}</button>
      <button type="button" className="btn btn-secondary" disabled={!canWrite} onClick={onFlag}>{t("mail.flag")}</button>
      <button type="button" className="btn btn-secondary" disabled={!canWrite} onClick={onDelete}>{t("mail.delete")}</button>
      <button type="button" className="btn btn-ghost" onClick={onClearSelection}>{t("common.clear")}</button>
    </div>}
  </>;
}

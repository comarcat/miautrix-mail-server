import type { EmailMessage } from "../../types";
import { useI18n } from "../../i18n";
import { mailIcons } from "../ui/icons";
import { Checkbox } from "../ui/Checkbox";

export interface InboxToolbarProps {
  onComposeClick: () => void; onRefreshMessages: () => Promise<void>; onOpenRulesClick: () => void;
  canWriteCurrentMailbox: boolean; selectedIds: string[]; displayedMessage: EmailMessage | null;
  allVisibleSelected: boolean; onToggleSelectAll: () => void; onToggleGroupByFlag: () => void;
  onArchiveSelected: (messageId: string) => void; onJunkSelected: (messageId: string) => void;
  onMoveDisplayed: () => void; onMarkDisplayedRead: (messageId: string, isRead: boolean) => void;
  onRequestDelete: () => void; openFlagMenu: (messageIds: string[], x?: number, y?: number) => void; handlePrint: () => void;
}
export function InboxToolbar({ onRefreshMessages, canWriteCurrentMailbox, selectedIds, displayedMessage, allVisibleSelected, onToggleSelectAll, onToggleGroupByFlag, onArchiveSelected, onJunkSelected, onRequestDelete, openFlagMenu }: InboxToolbarProps) {
  const { t } = useI18n();
  const button = "inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container disabled:opacity-40";
  const actions = [
    [t("mail.refresh"), mailIcons.refresh, () => void onRefreshMessages(), false],
    [t("mail.archive"), mailIcons.archive, () => displayedMessage && onArchiveSelected(displayedMessage.id), !canWriteCurrentMailbox || !displayedMessage],
    [t("mail.junk"), mailIcons.junk, () => displayedMessage && onJunkSelected(displayedMessage.id), !canWriteCurrentMailbox || !displayedMessage],
    [t("mail.delete"), mailIcons.delete, onRequestDelete, !canWriteCurrentMailbox],
    [t("mail.flag"), mailIcons.flag, () => openFlagMenu(selectedIds.length ? selectedIds : displayedMessage ? [displayedMessage.id] : []), !canWriteCurrentMailbox],
  ] as const;
  return <div className="hidden min-h-12 items-center justify-between gap-gutter-sm border-b border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest md:flex">
    <div className="flex items-center gap-gutter-xs"><Checkbox title={t("mail.selectAll")} checked={allVisibleSelected} onChange={onToggleSelectAll} aria-label={t("mail.selectAll")} className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"/>{actions.map(([label, Icon, onClick, disabled]) => <button key={label} type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className={button}><Icon size={18}/></button>)}</div>
    <div className="flex items-center gap-gutter-xs"><button type="button" onClick={onToggleGroupByFlag} className="inline-flex items-center gap-gutter-xs rounded px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"><mailIcons.forum size={16}/>{t("mail.threads")}</button><button type="button" aria-label={t("mail.sortMessages")} className={button}><mailIcons.sort size={18}/></button></div>
  </div>;
}

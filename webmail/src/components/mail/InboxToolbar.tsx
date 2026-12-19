import type { EmailMessage } from "../../types";
import { useI18n } from "../../i18n";
import { mailIcons } from "../ui/icons";
import { Checkbox } from "../ui/Checkbox";

export interface InboxToolbarProps {
  onComposeClick: () => void; onRefreshMessages: () => Promise<void>; onOpenRulesClick: () => void;
  canWriteCurrentMailbox: boolean; selectedIds: string[]; displayedMessage: EmailMessage | null;
  allVisibleSelected: boolean; onToggleSelectAll: () => void;
  onArchiveSelected: (messageId: string) => void; onJunkSelected: (messageId: string) => void;
  onMoveDisplayed: () => void; onMarkDisplayedRead: (messageId: string, isRead: boolean) => void;
  onRequestDelete: () => void; openFlagMenu: (messageIds: string[], x?: number, y?: number) => void; handlePrint: () => void;
}

export function InboxToolbar({ onRefreshMessages, onOpenRulesClick, canWriteCurrentMailbox, selectedIds, displayedMessage, allVisibleSelected, onToggleSelectAll, onArchiveSelected, onJunkSelected, onMoveDisplayed, onMarkDisplayedRead, onRequestDelete, openFlagMenu, handlePrint }: InboxToolbarProps) {
  const { t } = useI18n();
  const button = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-light-on-surface-variant transition-colors hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container disabled:cursor-not-allowed disabled:opacity-40";
  const actions = [
    [t("mail.refresh"), <mailIcons.refresh key="refresh" size={17} />, () => void onRefreshMessages(), false],
    [t("mail.archive"), <mailIcons.archive key="archive" size={17} />, () => displayedMessage && onArchiveSelected(displayedMessage.id), !canWriteCurrentMailbox || !displayedMessage],
    [t("mail.junk"), <mailIcons.junk key="junk" size={17} />, () => displayedMessage && onJunkSelected(displayedMessage.id), !canWriteCurrentMailbox || !displayedMessage],
    [t("mail.delete"), <mailIcons.delete key="delete" size={17} />, onRequestDelete, !canWriteCurrentMailbox],
    [t("mail.flag"), <mailIcons.flag key="flag" size={17} />, () => openFlagMenu(selectedIds.length ? selectedIds : displayedMessage ? [displayedMessage.id] : []), !canWriteCurrentMailbox],
    [displayedMessage?.isUnread ? t("mail.markRead") : t("mail.markUnread"), <mailIcons.markRead key="mark-read" size={17} />, () => displayedMessage && onMarkDisplayedRead(displayedMessage.id, displayedMessage.isUnread), !canWriteCurrentMailbox || !displayedMessage],
    [t("mail.moveToFolder"), <mailIcons.move key="move" size={17} />, onMoveDisplayed, !canWriteCurrentMailbox || !displayedMessage],
    [t("mail.print"), <mailIcons.print key="print" size={17} />, handlePrint, false],
    [t("mail.filterRules"), <mailIcons.settings key="settings" size={17} />, onOpenRulesClick, false],
  ] as const;
  return <div className="hidden min-h-12 items-center gap-1 overflow-x-auto border-b border-light-outline-variant bg-light-surface-container-low px-2 dark:border-dark-outline-variant dark:bg-dark-surface-container-low md:flex">
    <Checkbox title={t("mail.selectAll")} checked={allVisibleSelected} onChange={onToggleSelectAll} aria-label={t("mail.selectAll")} />
    {actions.map(([label, icon, action, disabled]) => <button key={label} type="button" className={button} title={label} aria-label={label} disabled={disabled} onClick={action}>{icon}</button>)}
  </div>;
}

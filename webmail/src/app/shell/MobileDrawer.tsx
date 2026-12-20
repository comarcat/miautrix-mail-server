import { Sidebar } from "./Sidebar";
import type { InboxFoldersSidebarProps } from "../../components/mail/InboxFoldersSidebar";
import { useI18n } from "../../i18n";

export function MobileDrawer({
  open,
  onClose,
  folders,
  onCompose,
  messageFilter,
  onMessageFilterChange,
  unreadCount,
  flaggedCount,
}: {
  open: boolean;
  onClose: () => void;
  folders: Omit<InboxFoldersSidebarProps, "className" | "showInfoDialog">;
  onCompose: () => void;
  messageFilter: "unread" | "flagged" | null;
  onMessageFilterChange: (filter: "unread" | "flagged" | null) => void;
  unreadCount: number;
  flaggedCount: number;
}) {
  const { t } = useI18n();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex desk:hidden" role="presentation">
      <button
        type="button"
        aria-label={t("mail.closeFolders")}
        onClick={onClose}
        className="fixed inset-0 bg-light-primary/40 dark:bg-black/60"
      />
      <Sidebar
        folders={folders}
        onCompose={onCompose}
        messageFilter={messageFilter}
        onMessageFilterChange={onMessageFilterChange}
        unreadCount={unreadCount}
        flaggedCount={flaggedCount}
        mobile
        onClose={onClose}
      />
    </div>
  );
}

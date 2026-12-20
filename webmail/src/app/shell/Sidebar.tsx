import { useState } from "react";
import { InboxFoldersSidebar } from "../../components/mail/InboxFoldersSidebar";
import { shellIcons as icons } from "../../components/ui/icons";
import { useI18n } from "../../i18n";
import type { InboxFoldersSidebarProps } from "../../components/mail/InboxFoldersSidebar";

type FolderProps = Omit<
  InboxFoldersSidebarProps,
  "className" | "showInfoDialog"
>;

type SidebarProps = {
  folders: FolderProps;
  onCompose: () => void;
  messageFilter: "unread" | "flagged" | null;
  onMessageFilterChange: (filter: "unread" | "flagged" | null) => void;
  unreadCount: number;
  flaggedCount: number;
  mobile?: boolean;
  onClose?: () => void;
};

export function Sidebar({
  folders,
  onCompose,
  messageFilter,
  onMessageFilterChange,
  unreadCount,
  flaggedCount,
  mobile = false,
  onClose,
}: SidebarProps) {
  const { t } = useI18n();
  const [info, setInfo] = useState<{ title: string; message: string } | null>(
    null,
  );
  const [deleteFolderId, setDeleteFolderId] = useState<string | null>(null);
  const { onDeleteFolderWithConfirm, onSelectFolder, ...otherFolderProps } =
    folders;
  const folderTreeProps: InboxFoldersSidebarProps = {
    ...otherFolderProps,
    className:
      "!static !min-h-0 !w-full !flex-1 !overflow-visible !border-0 !bg-transparent !p-0 !transform-none",
    onSelectFolder: (mailboxId, folderId) => {
      onSelectFolder(mailboxId, folderId);
      onClose?.();
    },
    onDeleteFolderWithConfirm: (folderId) => setDeleteFolderId(folderId),
    showInfoDialog: (title, message) => setInfo({ title, message }),
  };

  return (
    <aside
      role="presentation"
      className={`${mobile ? "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] shadow-xl" : "hidden w-[260px] shrink-0 border-r desk:flex"} min-h-0 flex-col gap-gutter-lg overflow-y-auto border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low`}
    >
      {mobile && (
        <div className="flex items-center justify-between">
          <span className="font-headline text-title-md text-light-primary dark:text-dark-primary">
            {t("mail.foldersSidebar")}
          </span>
          <button
            type="button"
            aria-label={t("mail.closeFolders")}
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <icons.close size={18} />
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          onCompose();
          onClose?.();
        }}
        className="inline-flex w-full shrink-0 items-center justify-center gap-gutter-sm rounded bg-light-secondary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-secondary shadow-sm transition-opacity duration-state-change hover:opacity-90 dark:bg-dark-secondary dark:text-dark-on-secondary"
      >
        <icons.edit_square size={18} />
        {t("nav.newMessage")}
      </button>
      <InboxFoldersSidebar
        {...folderTreeProps}
        afterInbox={(
          <nav aria-label={t("mail.virtualFolders")} className="grid gap-gutter-xs">
        <button
          type="button"
          aria-current={messageFilter === "unread" ? "page" : undefined}
          onClick={() => {
            onMessageFilterChange(messageFilter === "unread" ? null : "unread");
            onClose?.();
          }}
          className={`flex items-center justify-between rounded px-gutter-md py-gutter-xs text-left font-body text-body-md transition-colors ${messageFilter === "unread" ? "bg-light-surface-container-highest text-light-primary dark:bg-dark-surface-container-highest dark:text-dark-primary" : "text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"}`}
        >
          <span className="flex items-center gap-gutter-sm">
            <icons.unread size={18} />
            {t("mail.unread")}
          </span>
          <span className="font-mono text-mono-sm tabular-nums">
            {unreadCount}
          </span>
        </button>
        <button
          type="button"
          aria-current={messageFilter === "flagged" ? "page" : undefined}
          onClick={() => {
            onMessageFilterChange(
              messageFilter === "flagged" ? null : "flagged",
            );
            onClose?.();
          }}
          className={`flex items-center justify-between rounded px-gutter-md py-gutter-xs text-left font-body text-body-md transition-colors ${messageFilter === "flagged" ? "bg-light-surface-container-highest text-light-primary dark:bg-dark-surface-container-highest dark:text-dark-primary" : "text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"}`}
        >
          <span className="flex items-center gap-gutter-sm">
            <icons.flag size={18} />
            {t("mail.flagged")}
          </span>
          <span className="font-mono text-mono-sm tabular-nums">
            {flaggedCount}
          </span>
        </button>
          </nav>
        )}
      />
      {info && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-black/40 p-4"
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="folder-info-title"
            className="grid w-full max-w-md gap-4 rounded-lg bg-light-surface-container-lowest p-6 shadow-xl dark:bg-dark-surface-container-lowest"
          >
            <h2 id="folder-info-title" className="m-0 text-title-lg">
              {info.title}
            </h2>
            <p>{info.message}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInfo(null)}
                className="rounded px-4 py-2"
              >
                {t("common.close")}
              </button>
            </div>
          </section>
        </div>
      )}
      {deleteFolderId && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-black/40 p-4"
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="folder-delete-title"
            className="grid w-full max-w-md gap-4 rounded-lg bg-light-surface-container-lowest p-6 shadow-xl dark:bg-dark-surface-container-lowest"
          >
            <h2 id="folder-delete-title" className="m-0 text-title-lg">
              {t("mail.deleteFolder")}
            </h2>
            <p>{t("mail.deleteFolderConfirm")}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteFolderId(null)}
                className="rounded px-4 py-2"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteFolderWithConfirm(deleteFolderId);
                  setDeleteFolderId(null);
                }}
                className="danger rounded bg-light-error px-4 py-2 text-light-on-error dark:bg-dark-error dark:text-dark-on-error"
              >
                {t("common.confirm")}
              </button>
            </div>
          </section>
        </div>
      )}
    </aside>
  );
}

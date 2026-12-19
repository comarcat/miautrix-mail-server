import { useEffect, useState, type ReactNode } from "react";
import type { InboxFoldersSidebarProps } from "../components/mail/InboxFoldersSidebar";
import type { BeforeInstallPromptEvent } from "../pwa/types";
import { BottomNav } from "./shell/BottomNav";
import { MobileDrawer } from "./shell/MobileDrawer";
import { Sidebar } from "./shell/Sidebar";
import { TopBar, type ShellTab } from "./shell/TopBar";
import { useI18n } from "../i18n";

type FolderSidebarProps = Omit<
  InboxFoldersSidebarProps,
  "className" | "showInfoDialog"
>;

type PwaState = {
  show: boolean;
  prompt: BeforeInstallPromptEvent | null;
  ios: boolean;
  standalone: boolean;
  isOnline: boolean;
  install: () => void;
  dismiss: () => void;
};

export function Shell({
  children,
  activeTab,
  onNavigate,
  onCompose,
  email,
  onSignOut,
  folders,
  folderTitle,
  unreadCount,
  searchQuery,
  onSearchQueryChange,
  pwa,
  messageFilter,
  onMessageFilterChange,
  unreadVirtualCount,
  flaggedVirtualCount,
  mobileMailOverlayOpen = false,
  mobileInboxFilter = "all",
  onMobileInboxFilterChange = () => {},
}: {
  children: ReactNode;
  activeTab: ShellTab;
  onNavigate: (tab: ShellTab) => void;
  onCompose: () => void;
  email: string;
  onSignOut: () => void;
  folders: FolderSidebarProps;
  folderTitle: string;
  unreadCount: number;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  messageFilter: "unread" | "flagged" | null;
  onMessageFilterChange: (filter: "unread" | "flagged" | null) => void;
  unreadVirtualCount: number;
  flaggedVirtualCount: number;
  mobileMailOverlayOpen?: boolean;
  mobileInboxFilter?: "all" | "unread" | "attachments" | "flagged";
  onMobileInboxFilterChange?: (filter: "all" | "unread" | "attachments" | "flagged") => void;
  pwa: PwaState;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768);
  const hideMobileMailChrome = activeTab === "inbox" && mobileMailOverlayOpen;
  const { t } = useI18n();

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const navigate = (tab: ShellTab) => {
    onNavigate(tab);
    setDrawerOpen(false);
  };
  const selectFolder: FolderSidebarProps["onSelectFolder"] = (
    mailboxId,
    folderId,
  ) => {
    onSearchQueryChange("");
    onMessageFilterChange(null);
    folders.onSelectFolder(mailboxId, folderId);
    setDrawerOpen(false);
  };
  const folderProps: FolderSidebarProps = {
    ...folders,
    onSelectFolder: selectFolder,
  };
  const changeVirtualFilter = (filter: "unread" | "flagged" | null) => {
    if (filter) {
      const currentMailbox = folders.sharedMailboxGroups.find(
        (group) => group.account.id === folders.currentMailboxId,
      );
      const mailboxFolders = currentMailbox?.folders ?? folders.mailboxes;
      const currentFolder = mailboxFolders.find(
        (folder) => folder.id === folders.currentFolderId,
      );
      if (currentFolder?.role !== "inbox") {
        const inbox = mailboxFolders.find((folder) => folder.role === "inbox");
        if (inbox) selectFolder(folders.currentMailboxId, inbox.id);
      }
    }
    onMessageFilterChange(filter);
  };

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-light-surface text-light-on-surface font-body antialiased dark:bg-dark-surface dark:text-dark-on-surface">
      <TopBar
        activeTab={activeTab}
        showMobileHeader={activeTab === "inbox" && !mobileMailOverlayOpen}
        email={email}
        folderTitle={folderTitle}
        unreadCount={unreadCount}
        onNavigate={navigate}
        onSignOut={onSignOut}
        onOpenDrawer={() => setDrawerOpen(true)}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
        pwa={pwa}
        mobileInboxFilter={mobileInboxFilter}
        onMobileInboxFilterChange={onMobileInboxFilterChange}
      />
      <div className="flex min-h-0 flex-1">
        {!isMobile && activeTab === "inbox" && (
          <Sidebar
            folders={folderProps}
            onCompose={onCompose}
            messageFilter={messageFilter}
            onMessageFilterChange={changeVirtualFilter}
            unreadCount={unreadVirtualCount}
            flaggedCount={flaggedVirtualCount}
          />
        )}
        <main className={`min-h-0 min-w-0 flex-1 overflow-hidden ${hideMobileMailChrome ? "pb-0" : "pb-16 md:pb-0"} [&_.wm-mobile-compose]:hidden [&_.wm-mobile-inbox-heading]:hidden [&_.mobile-folder-toggle]:hidden md:[&_.wm-sidebar]:hidden md:[&_.wm-ribbon-group:first-child]:hidden`}>
          {isMobile && activeTab === "rules" && (
            <div className="flex justify-end border-b border-light-outline-variant px-gutter-md py-gutter-xs dark:border-dark-outline-variant">
              <button type="button" onClick={onSignOut} className="font-label text-label-sm text-light-on-surface-variant hover:text-light-error dark:text-dark-on-surface-variant dark:hover:text-dark-error">
                {t("nav.signOut")}
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        folders={folderProps}
        onCompose={onCompose}
        messageFilter={messageFilter}
        onMessageFilterChange={changeVirtualFilter}
        unreadCount={unreadVirtualCount}
        flaggedCount={flaggedVirtualCount}
      />
      {isMobile && !hideMobileMailChrome && (
        <BottomNav
          activeTab={activeTab}
          onNavigate={navigate}
          onCompose={onCompose}
          showCompose={activeTab === "inbox"}
        />
      )}
    </div>
  );
}

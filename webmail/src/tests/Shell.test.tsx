import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Shell } from "../app/Shell";
import { I18nProvider } from "../i18n";

function renderShell(activeTab: "inbox" | "calendar" | "contacts" | "rules", width: number, mobileMailOverlayOpen = false, height = 768) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
  return render(
    <I18nProvider>
      <Shell
        activeTab={activeTab}
        mobileMailOverlayOpen={mobileMailOverlayOpen}
        onNavigate={vi.fn()}
        onCompose={vi.fn()}
        email="a@b.test"
        onSignOut={vi.fn()}
        folders={{
          mailboxes: [], sharedMailboxGroups: [], currentMailboxId: "", currentFolderId: "",
          canWriteCurrentMailbox: false, canManagePersonalFolders: false,
          onSelectFolder: vi.fn(), onMoveMessage: vi.fn(), onMoveFolder: vi.fn(),
          onCreateFolder: vi.fn(), onRenameFolder: vi.fn(), onDeleteFolderWithConfirm: vi.fn(),
        }}
        folderTitle="Inbox"
        unreadCount={0}
        searchQuery=""
        onSearchQueryChange={vi.fn()}
        messageFilter={null}
        onMessageFilterChange={vi.fn()}
        unreadVirtualCount={0}
        flaggedVirtualCount={0}
        pwa={{ show: false, prompt: null, ios: false, standalone: false, isOnline: true, install: vi.fn(), dismiss: vi.fn() }}
      >
        Content
      </Shell>
    </I18nProvider>,
  );
}

describe("Shell responsive navigation", () => {
  it("keeps the folder sidebar, mobile header, and compose FAB on mail", () => {
    const desktop = renderShell("inbox", 1024);
    expect(desktop.container.querySelector('aside[role="presentation"]')).toBeInTheDocument();
    desktop.unmount();

    renderShell("inbox", 390);
    expect(screen.getByRole("button", { name: "Open folders and mailboxes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Compose" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Inbox" })).toBeInTheDocument();
  });

  it("uses compact navigation for a short landscape viewport", () => {
    renderShell("inbox", 915, false, 412);
    expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("hides mail chrome while a reader or selection overlay is open", () => {
    renderShell("inbox", 390, true);
    expect(screen.queryByRole("navigation", { name: "Mobile navigation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open folders and mailboxes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Compose" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Inbox" })).not.toBeInTheDocument();
  });

  it("hides mail chrome on calendar and contacts tabs", () => {
    for (const tab of ["calendar", "contacts"] as const) {
      const { container, unmount } = renderShell(tab, 1024);
      expect(container.querySelector('aside[role="presentation"]')).not.toBeInTheDocument();
      unmount();

      const mobile = renderShell(tab, 390);
      expect(screen.queryByRole("button", { name: "Open folders and mailboxes" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Compose" })).not.toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "Inbox" })).not.toBeInTheDocument();
      expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toBeInTheDocument();
      mobile.unmount();
    }
  });

  it("does not add a duplicate sign-out row above mobile settings", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    render(
      <I18nProvider>
        <Shell
          activeTab="rules"
          onNavigate={vi.fn()}
          onCompose={vi.fn()}
          email="a@b.test"
          onSignOut={vi.fn()}
          folders={{
            mailboxes: [], sharedMailboxGroups: [], currentMailboxId: "", currentFolderId: "",
            canWriteCurrentMailbox: false, canManagePersonalFolders: false,
            onSelectFolder: vi.fn(), onMoveMessage: vi.fn(), onMoveFolder: vi.fn(),
            onCreateFolder: vi.fn(), onRenameFolder: vi.fn(), onDeleteFolderWithConfirm: vi.fn(),
          }}
          folderTitle="Settings"
          unreadCount={0}
          searchQuery=""
          onSearchQueryChange={vi.fn()}
          messageFilter={null}
          onMessageFilterChange={vi.fn()}
          unreadVirtualCount={0}
          flaggedVirtualCount={0}
          pwa={{ show: false, prompt: null, ios: false, standalone: false, isOnline: true, install: vi.fn(), dismiss: vi.fn() }}
        >
          Settings
        </Shell>
      </I18nProvider>,
    );
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });

  it("renders the four section links in its bottom navigation on a mobile viewport", () => {
    const { unmount } = renderShell("inbox", 390);
    const mobileNav = screen.getByRole("navigation", { name: "Mobile navigation" });
    expect(within(mobileNav).getAllByRole("button")).toHaveLength(4);
    expect(within(mobileNav).getByRole("button", { name: "Contacts" })).toBeInTheDocument();

    act(() => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
      window.dispatchEvent(new Event("resize"));
    });
    expect(screen.queryByRole("navigation", { name: "Mobile navigation" })).not.toBeInTheDocument();
    unmount();
  });
});

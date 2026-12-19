import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Shell } from "../app/Shell";
import { I18nProvider } from "../i18n";

describe("Shell responsive navigation", () => {
  it("hides the mobile mail chrome while a reader or selection overlay is open", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    render(<I18nProvider><Shell activeTab="inbox" onNavigate={vi.fn()} onCompose={vi.fn()} email="a@b.test" onSignOut={vi.fn()} folders={{ mailboxes: [], sharedMailboxGroups: [], currentMailboxId: "", currentFolderId: "", canWriteCurrentMailbox: false, canManagePersonalFolders: false, onSelectFolder: vi.fn(), onMoveMessage: vi.fn(), onMoveFolder: vi.fn(), onCreateFolder: vi.fn(), onRenameFolder: vi.fn(), onDeleteFolderWithConfirm: vi.fn() }} folderTitle="Inbox" unreadCount={0} searchQuery="" onSearchQueryChange={vi.fn()} messageFilter={null} onMessageFilterChange={vi.fn()} unreadVirtualCount={0} flaggedVirtualCount={0} mobileMailOverlayOpen pwa={{ show: false, prompt: null, ios: false, standalone: false, isOnline: true, install: vi.fn(), dismiss: vi.fn() }}>Reader</Shell></I18nProvider>);
    expect(screen.queryByRole("navigation", { name: "Mobile navigation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Inbox" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Redactar" })).not.toBeInTheDocument();
  });

  it("hides the mail folder sidebar on calendar screens", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
    const { container } = render(
      <I18nProvider>
        <Shell
          activeTab="calendar"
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
          Calendar
        </Shell>
      </I18nProvider>,
    );
    expect(container.querySelector('aside[role="presentation"]')).not.toBeInTheDocument();
    act(() => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
      window.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Calendario" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Redactar" })).not.toBeInTheDocument();
  });

  it("keeps sign out available on mobile settings", () => {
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
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("renders the four section links in its bottom navigation on a mobile viewport", () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 390,
    });
    render(
      <I18nProvider>
        <Shell
          activeTab="inbox"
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
    const mobileNav = screen.getByRole("navigation", {
      name: "Mobile navigation",
    });
    expect(within(mobileNav).getAllByRole("button")).toHaveLength(4);
    expect(
      within(mobileNav).getByRole("button", { name: "Contacts" }),
    ).toBeInTheDocument();
    act(() => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: 1024,
      });
      window.dispatchEvent(new Event("resize"));
    });
    expect(
      screen.queryByRole("navigation", { name: "Mobile navigation" }),
    ).not.toBeInTheDocument();
  });
});

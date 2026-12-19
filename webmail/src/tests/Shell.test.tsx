import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Shell } from "../app/Shell";
import { I18nProvider } from "../i18n";

describe("Shell responsive navigation", () => {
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
          mailboxes={[]}
          activeFolderId=""
          mailboxId=""
          onFolderChange={vi.fn()}
          unreadCount={0}
          pwa={{ show: false, prompt: null, ios: false, install: vi.fn(), dismiss: vi.fn() }}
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

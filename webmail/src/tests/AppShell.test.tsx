import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "../components/AppShell";
import { I18nProvider } from "../i18n";

describe("AppShell responsive navigation", () => {
  it("renders the four section links in its bottom navigation on a mobile viewport", () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 390,
    });
    render(
      <I18nProvider>
        <AppShell
          active="mail"
          onNavigate={vi.fn()}
          onCompose={vi.fn()}
          email="a@b.test"
          onSignOut={vi.fn()}
        >
          Content
        </AppShell>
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

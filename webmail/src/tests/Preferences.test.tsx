import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider, useI18n } from "../i18n";

function PreferencesProbe() {
  const preferences = useI18n();
  return (
    <>
      <output>
        {preferences.language}:{preferences.theme}
      </output>
      <button onClick={() => preferences.setLanguage("es")}>
        Choose Spanish
      </button>
      <button onClick={() => preferences.setTheme("dark")}>Choose dark</button>
      <button onClick={() => preferences.setTheme("light")}>
        Choose light
      </button>
    </>
  );
}

describe("language and theme preferences", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    window.history.replaceState({}, "", "/");
  });

  it("detects Spanish from the browser when there is no saved language", () => {
    vi.stubGlobal("navigator", { language: "es-MX" });
    render(
      <I18nProvider>
        <PreferencesProbe />
      </I18nProvider>,
    );
    expect(screen.getByText("es:system")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("uses a persisted language and theme override", () => {
    localStorage.setItem("miautrix.lang", "es");
    localStorage.setItem("miautrix.theme", "dark");
    render(
      <I18nProvider>
        <PreferencesProbe />
      </I18nProvider>,
    );
    expect(screen.getByText("es:dark")).toBeInTheDocument();
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement).toHaveAttribute("lang", "es");
  });

  it("honors the E2 screenshot theme query in dev previews", () => {
    window.history.replaceState({}, "", "/?mock=e2&lang=es&theme=dark");
    render(
      <I18nProvider>
        <PreferencesProbe />
      </I18nProvider>,
    );
    expect(screen.getByText("es:dark")).toBeInTheDocument();
    expect(document.documentElement).toHaveClass("dark");
  });

  it("persists theme choices and updates the root class", () => {
    render(
      <I18nProvider>
        <PreferencesProbe />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Choose dark" }));
    expect(localStorage.getItem("miautrix.theme")).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
    fireEvent.click(screen.getByRole("button", { name: "Choose light" }));
    expect(localStorage.getItem("miautrix.theme")).toBe("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });
});

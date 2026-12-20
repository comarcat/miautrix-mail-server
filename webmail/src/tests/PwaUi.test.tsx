import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n";
import { PwaInstallPrompt } from "../components/pwa/PwaInstallPrompt";
import { PwaNotificationPrompt } from "../components/pwa/PwaNotificationPrompt";
import { SystemNotices } from "../components/SystemNotices";
import { isIosDevice, usePwaRuntime } from "../pwa/usePwaRuntime";
import { act, renderHook } from "@testing-library/react";

function renderPwa(ui: ReactNode) {
  return render(<I18nProvider>{ui}</I18nProvider>);
}

describe("PWA UI states", () => {
  it("tracks browser connectivity and recognizes iPadOS desktop user agents", () => {
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Windows NT 10.0)", 0)).toBe(false);

    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    const { result } = renderHook(() => usePwaRuntime());
    expect(result.current.isOnline).toBe(true);
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    act(() => window.dispatchEvent(new Event("offline")));
    expect(result.current.isOnline).toBe(false);
  });

  it("shows iOS Add to Home Screen steps and allows dismissing the prompt", () => {
    const onDismiss = vi.fn();
    renderPwa(
      <PwaInstallPrompt installPrompt={null} ios onInstall={vi.fn()} onDismiss={onDismiss} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /how to install/i }));
    expect(screen.getByRole("dialog", { name: /add miautrix to your home screen/i })).toBeInTheDocument();
    expect(screen.getByText(/tap the share button/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /not now/i }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("offers the browser install prompt and hides for unsupported non-iOS browsers", () => {
    const onInstall = vi.fn();
    const installPrompt = { prompt: vi.fn(), userChoice: Promise.resolve({ outcome: "accepted" as const }) } as any;
    const { rerender } = renderPwa(
      <PwaInstallPrompt installPrompt={installPrompt} ios={false} onInstall={onInstall} onDismiss={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^install$/i }));
    expect(onInstall).toHaveBeenCalledOnce();

    rerender(<I18nProvider><PwaInstallPrompt installPrompt={null} ios={false} onInstall={onInstall} onDismiss={vi.fn()} /></I18nProvider>);
    expect(screen.queryByRole("region", { name: /install miautrix webmail/i })).not.toBeInTheDocument();
  });

  it("shows offline status through the unified system notices", () => {
    renderPwa(<SystemNotices offline />);
    expect(screen.getByText(/showing saved mail/i)).toBeInTheDocument();
  });

  it("requests notification permission and allows dismissing the prompt", () => {
    const onDismiss = vi.fn();
    const onEnable = vi.fn();
    renderPwa(<PwaNotificationPrompt onDismiss={onDismiss} onEnable={onEnable} />);
    expect(screen.getByRole("button", { name: "Enable" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Enable" }));
    expect(onEnable).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("shows installation help when the browser has no deferred install prompt", () => {
    renderPwa(<PwaInstallPrompt installPrompt={null} ios={false} showInstructions onInstall={vi.fn()} onDismiss={vi.fn()} />);
    expect(screen.getByRole("button", { name: /how to install/i })).toBeInTheDocument();
  });

  it("renders update and maintenance notices with the reload action", () => {
    const onReload = vi.fn();
    renderPwa(<SystemNotices updateAvailable maintenance onReload={onReload} />);
    expect(screen.getByText("A new version is available")).toBeInTheDocument();
    expect(screen.getByText(/scheduled maintenance/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(onReload).toHaveBeenCalledOnce();
  });

  it("renders the mobile install prompt as a dismissible bottom sheet", () => {
    const onDismiss = vi.fn();
    const installPrompt = { prompt: vi.fn(), userChoice: Promise.resolve({ outcome: "accepted" as const }) } as any;
    renderPwa(<PwaInstallPrompt installPrompt={installPrompt} ios={false} presentation="sheet" onInstall={vi.fn()} onDismiss={onDismiss} />);
    expect(screen.getByRole("dialog", { name: "Install Miautrix Webmail" })).toHaveAttribute("aria-modal", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

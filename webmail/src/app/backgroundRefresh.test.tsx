import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseRefreshInterval, triggerBackgroundRefresh, useBackgroundRefresh, type RefreshAction } from "./backgroundRefresh";

function RefreshHarness({ interval, enabled, onRefresh, onReady }: { interval: number | null; enabled: boolean; onRefresh: () => void | Promise<void>; onReady?: (request: () => void) => void }) {
  const requestRefresh = useBackgroundRefresh(interval, enabled, onRefresh);
  onReady?.(requestRefresh);
  return null;
}

describe("background refresh scheduling", () => {
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  });

  it("parses the saved interval with a five minute default and supports off", () => {
    expect(parseRefreshInterval(null)).toBe(300_000);
    expect(parseRefreshInterval("1m")).toBe(60_000);
    expect(parseRefreshInterval("off")).toBeNull();
  });

  it("refreshes at the configured interval without flashing a loading state", async () => {
    vi.useFakeTimers();
    const onRefresh = vi.fn();
    render(<RefreshHarness interval={60_000} enabled onRefresh={onRefresh} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(59_999); });
    expect(onRefresh).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("pauses while hidden and refreshes immediately on return when overdue", async () => {
    vi.useFakeTimers();
    const onRefresh = vi.fn();
    render(<RefreshHarness interval={1_000} enabled onRefresh={onRefresh} />);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(onRefresh).not.toHaveBeenCalled();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await Promise.resolve(); });
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("skips offline refreshes and resumes when the browser comes online", async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    const onRefresh = vi.fn();
    render(<RefreshHarness interval={1_000} enabled onRefresh={onRefresh} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(onRefresh).not.toHaveBeenCalled();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    await act(async () => { window.dispatchEvent(new Event("online")); await Promise.resolve(); });
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("coalesces overlapping triggers into the active refresh plus one queued refresh", async () => {
    let finish: (() => void) | undefined;
    let request: () => void = () => {};
    const onRefresh = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    render(<RefreshHarness interval={null} enabled onRefresh={onRefresh} onReady={(value) => { request = value; }} />);
    act(() => { request(); request(); request(); });
    await act(async () => { await Promise.resolve(); });
    expect(onRefresh).toHaveBeenCalledOnce();
    await act(async () => { finish?.(); await Promise.resolve(); await Promise.resolve(); });
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  it.each(["send", "delete", "move", "archive", "spam", "bulk"] as RefreshAction[])("triggers background data refresh after %s", async (action) => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    triggerBackgroundRefresh(action, refresh);
    await act(async () => { await Promise.resolve(); });
    expect(refresh).toHaveBeenCalledOnce();
  });
});

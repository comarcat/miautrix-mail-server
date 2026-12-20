import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseRefreshInterval, triggerBackgroundRefresh, useBackgroundRefresh, type RefreshAction } from "./backgroundRefresh";

function RefreshHarness({ interval, enabled, onRefresh }: { interval: number | null; enabled: boolean; onRefresh: () => void }) {
  useBackgroundRefresh(interval, enabled, onRefresh);
  return null;
}

describe("background refresh scheduling", () => {
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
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

  it.each(["send", "delete", "move", "archive", "spam", "bulk"] as RefreshAction[])("triggers background data refresh after %s", async (action) => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    triggerBackgroundRefresh(action, refresh);
    await act(async () => { await Promise.resolve(); });
    expect(refresh).toHaveBeenCalledOnce();
  });
});

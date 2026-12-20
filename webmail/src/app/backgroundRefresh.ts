import { useEffect, useRef } from "react";

export type RefreshAction = "send" | "delete" | "move" | "archive" | "spam" | "bulk";

export function parseRefreshInterval(value: string | null | undefined): number | null {
  if (value === "off") return null;
  const minutes = Number.parseInt((value || "5m").replace("m", ""), 10);
  return (Number.isFinite(minutes) && minutes > 0 ? minutes : 5) * 60_000;
}

export function triggerBackgroundRefresh(action: RefreshAction, refresh: () => Promise<void> | void): void {
  if (!["send", "delete", "move", "archive", "spam", "bulk"].includes(action)) return;
  void Promise.resolve().then(() => refresh()).catch(() => undefined);
}

export function useBackgroundRefresh(intervalMs: number | null, enabled: boolean, onRefresh: () => Promise<void> | void): void {
  const refreshRef = useRef(onRefresh);
  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled || intervalMs === null) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let dueAt = Date.now() + intervalMs;
    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const run = () => {
      if (document.visibilityState === "hidden") return;
      dueAt = Date.now() + intervalMs;
      void Promise.resolve().then(() => refreshRef.current()).catch(() => undefined);
      schedule();
    };
    const schedule = () => {
      clearTimer();
      if (document.visibilityState === "hidden") return;
      timer = setTimeout(run, Math.max(0, dueAt - Date.now()));
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        clearTimer();
      } else {
        if (Date.now() >= dueAt) {
          dueAt = Date.now() + intervalMs;
          void Promise.resolve().then(() => refreshRef.current()).catch(() => undefined);
        }
        schedule();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    schedule();
    return () => {
      clearTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, intervalMs]);
}

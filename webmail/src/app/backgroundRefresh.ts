import { useCallback, useEffect, useRef } from "react";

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

export function useBackgroundRefresh(intervalMs: number | null, enabled: boolean, onRefresh: () => Promise<void> | void): () => void {
  const refreshRef = useRef(onRefresh);
  const enabledRef = useRef(enabled);
  const runningRef = useRef(false);
  const queuedRef = useRef(false);
  const requestRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);
  useEffect(() => { enabledRef.current = enabled; }, [enabled]);

  const requestRefresh = useCallback(() => {
    if (!enabledRef.current || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    if (runningRef.current) {
      queuedRef.current = true;
      return;
    }
    runningRef.current = true;
    void Promise.resolve().then(() => refreshRef.current()).catch(() => undefined).finally(() => {
      runningRef.current = false;
      if (queuedRef.current) {
        queuedRef.current = false;
        requestRef.current();
      }
    });
  }, []);
  useEffect(() => { requestRef.current = requestRefresh; }, [requestRefresh]);

  useEffect(() => {
    if (!enabled || intervalMs === null) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let dueAt = Date.now() + intervalMs;
    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const run = () => {
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      dueAt = Date.now() + intervalMs;
      requestRefresh();
      schedule();
    };
    const schedule = () => {
      clearTimer();
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      timer = setTimeout(run, Math.max(0, dueAt - Date.now()));
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        clearTimer();
      } else {
        if (Date.now() >= dueAt && navigator.onLine) {
          dueAt = Date.now() + intervalMs;
          requestRefresh();
        }
        schedule();
      }
    };
    const onOnline = () => {
      if (document.visibilityState === "hidden") return;
      dueAt = Date.now() + intervalMs;
      requestRefresh();
      schedule();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    schedule();
    return () => {
      clearTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
    };
  }, [enabled, intervalMs, requestRefresh]);
  return requestRefresh;
}

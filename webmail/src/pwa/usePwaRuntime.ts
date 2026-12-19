import { useCallback, useEffect, useState } from "react";
import type { BeforeInstallPromptEvent } from "./types";

const INSTALL_DISMISSED_KEY = "miautrix.pwa.install-dismissed";

export function isIosDevice(userAgent: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) ||
    (userAgent.includes("Macintosh") && maxTouchPoints > 1);
}

function isStandaloneDisplay(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function usePwaRuntime() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(() =>
    localStorage.getItem(INSTALL_DISMISSED_KEY) === "1",
  );
  const [updateWaiting, setUpdateWaiting] = useState(() => import.meta.env.DEV && new URLSearchParams(window.location.search).get("screen") === "28");
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [standalone, setStandalone] = useState(isStandaloneDisplay);
  const preview = import.meta.env.DEV
    ? new URLSearchParams(window.location.search).get("pwaPreview")
    : null;
  const ios = isIosDevice(navigator.userAgent, navigator.maxTouchPoints) || preview === "ios";

  useEffect(() => {
    const updateOnlineState = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);
    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
    };
  }, []);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setStandalone(true);
      setInstallDismissed(true);
      localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
    };
    const onDisplayModeChange = () => setStandalone(isStandaloneDisplay());
    const displayMode = window.matchMedia?.("(display-mode: standalone)");

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    displayMode?.addEventListener("change", onDisplayModeChange);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      displayMode?.removeEventListener("change", onDisplayModeChange);
    };
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV || !("serviceWorker" in navigator)) return;
    let disposed = false;
    let hadController = Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (hadController) window.location.reload();
      hadController = true;
    };

    const onRegistration = (serviceWorkerRegistration: ServiceWorkerRegistration) => {
      if (disposed) return;
      setRegistration(serviceWorkerRegistration);
      setUpdateWaiting(Boolean(serviceWorkerRegistration.waiting && navigator.serviceWorker.controller));
      serviceWorkerRegistration.addEventListener("updatefound", () => {
        const installing = serviceWorkerRegistration.installing;
        installing?.addEventListener("statechange", () => {
          if (installing.state === "installed" && navigator.serviceWorker.controller) {
            setUpdateWaiting(true);
          }
        });
      });
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}service-worker.js`, { scope: import.meta.env.BASE_URL })
      .then(onRegistration)
      .catch(() => undefined);

    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  const dismissInstall = useCallback(() => {
    localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
    setInstallDismissed(true);
  }, []);

  const promptInstall = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);
    if (choice.outcome === "accepted") dismissInstall();
  }, [dismissInstall, installPrompt]);

  const activateWaitingWorker = useCallback(() => {
    if (registration?.waiting) {
      registration.waiting.postMessage({ type: "SKIP_WAITING" });
      return;
    }
    window.location.reload();
  }, [registration]);

  return {
    isOnline,
    ios,
    standalone,
    installPrompt,
    canInstall: !standalone && Boolean(installPrompt),
    showInstallPrompt: !standalone && !installDismissed && Boolean(installPrompt || ios),
    dismissInstall,
    promptInstall,
    updateWaiting,
    activateWaitingWorker,
  };
}

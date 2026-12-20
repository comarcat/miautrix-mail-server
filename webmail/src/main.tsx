import { createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

async function startWebmail() {
  let securityScreen: ComponentType | undefined;
  if (import.meta.env.DEV) {
    const query = new URLSearchParams(window.location.search);
    if (query.get("mock") === "1") {
      const screen = query.get("screen");
      const screenViews: Record<string, string> = {
        "01": "inbox", "02": "inbox", "05": "inbox", "06": "inbox", "15": "inbox", "19": "inbox", "22": "inbox", "23": "inbox", "24": "inbox", "27": "inbox", "28": "inbox",
        "07": "compose", "08": "compose", "09": "calendar", "10": "calendar",
        "17": "calendar", "29": "calendar",
        "11": "settings", "12": "settings", "13": "contacts", "14": "contacts", "16": "settings", "18": "settings", "20": "settings", "21": "settings", "25": "settings", "26": "compose", "31": "settings",
      };
      if (screen && screenViews[screen]) {
      if (["07", "08"].includes(screen)) query.set("mockComposer", "1");
        if (["09", "10", "17", "29"].includes(screen)) query.set("e4-preview", "1");
        if (["09", "10"].includes(screen)) query.set("e4-view", "week");
        if (screen === "13") query.set("e5-preview", "1");
        if (screen === "14") query.set("e5-preview", "1");
        if (["11", "12"].includes(screen)) query.set("view", "settings");
        if (["20", "25"].includes(screen)) query.set("view", "settings");
        if (["16", "18", "21", "31"].includes(screen)) query.set("view", "settings");
      if (screen === "26") query.set("view", "compose");
        history.replaceState(null, "", `${location.pathname}?${query.toString()}`);
      }
      const language = query.get("lang");
      const theme = query.get("theme");
      if (language === "es" || language === "en")
        localStorage.setItem("miautrix.lang", language);
      if (theme === "light" || theme === "dark")
        localStorage.setItem("miautrix.theme", theme);
      if (screen === "27") localStorage.removeItem("miautrix.pwa.install-dismissed");
      else localStorage.setItem("miautrix.pwa.install-dismissed", "1");
      if (screen === "28") localStorage.setItem("miautrix.pwa.notifications-dismissed", "1");
      else if (screen !== "27") localStorage.setItem("miautrix.pwa.notifications-dismissed", "1");
      if (screen === "27") localStorage.removeItem("miautrix.pwa.notifications-dismissed");
      const { freezeReferenceTime } = await import("./dev/fixtures");
      freezeReferenceTime();
      const { installMockApi } = await import("./dev/mockApi");
      await installMockApi();
      if (["03", "04"].includes(screen ?? "")) {
        const { R6Screen } = await import("./dev/screens/R6Screens");
        createRoot(document.getElementById("root")!).render(createElement(R6Screen));
        return;
      }
      if (["16", "18", "21", "31"].includes(screen ?? "")) {
        securityScreen = (await import("./dev/screens/security")).SecurityScreenshotScreen;
      }
      if (["03", "04", "27"].includes(screen ?? "")) {
        const installEvent = Object.assign(new Event("beforeinstallprompt"), {
          prompt: async () => undefined,
          userChoice: Promise.resolve({ outcome: "accepted", platform: "web" }),
        });
        window.setTimeout(() => window.dispatchEvent(installEvent), 0);
      }
      if (screen === "28") Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    }
  }
  createRoot(document.getElementById("root")!).render(securityScreen ? createElement(securityScreen) : <App />);
}

void startWebmail();

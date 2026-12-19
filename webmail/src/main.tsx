import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

async function startWebmail() {
  if (import.meta.env.DEV) {
    const query = new URLSearchParams(window.location.search);
    if (query.get("mock") === "1") {
      const screen = query.get("screen");
      const screenViews: Record<string, string> = {
        "01": "inbox", "02": "inbox", "05": "inbox", "06": "inbox", "15": "inbox", "19": "inbox", "22": "inbox", "23": "inbox", "24": "inbox",
        "07": "compose", "08": "compose", "09": "calendar", "10": "calendar",
        "17": "calendar", "29": "calendar",
        "11": "settings", "12": "settings", "13": "contacts", "14": "contacts",
      };
      if (screen && screenViews[screen]) {
        if (["07", "08"].includes(screen)) query.set("mockComposer", "1");
        if (["09", "10", "17", "29"].includes(screen)) query.set("e4-preview", "1");
        if (["09", "10"].includes(screen)) query.set("e4-view", "week");
        if (screen === "13") { query.set("e5-preview", "1"); query.set("e5-screen", "detail"); }
        if (screen === "14") query.set("e5-preview", "1");
        if (["11", "12"].includes(screen)) query.set("view", "settings");
        history.replaceState(null, "", `${location.pathname}?${query.toString()}`);
      }
      const language = query.get("lang");
      const theme = query.get("theme");
      if (language === "es" || language === "en")
        localStorage.setItem("miautrix.lang", language);
      if (theme === "light" || theme === "dark")
        localStorage.setItem("miautrix.theme", theme);
      if (screen !== "27") localStorage.setItem("miautrix.pwa.install-dismissed", "1");
      const { freezeReferenceTime } = await import("./dev/fixtures");
      freezeReferenceTime();
      const { installMockApi } = await import("./dev/mockApi");
      await installMockApi();
    }
  }
  createRoot(document.getElementById("root")!).render(<App />);
}

void startWebmail();

import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

async function startWebmail() {
  if (import.meta.env.DEV) {
    const query = new URLSearchParams(window.location.search);
    if (query.get("mock") === "1") {
      const language = query.get("lang");
      const theme = query.get("theme");
      if (language === "es" || language === "en")
        localStorage.setItem("miautrix.lang", language);
      if (theme === "light" || theme === "dark")
        localStorage.setItem("miautrix.theme", theme);
      const { installMockApi } = await import("./dev/mockApi");
      await installMockApi();
    }
  }
  createRoot(document.getElementById("root")!).render(<App />);
}

void startWebmail();

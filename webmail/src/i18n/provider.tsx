import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  detectLanguage,
  languageStorageKey,
  themeStorageKey,
  translate,
  type Language,
  type Preferences,
  type Theme,
} from "./core";
import { PreferencesContext } from "./context";

function readLanguage(): Language {
  if (import.meta.env.DEV) {
    const query = new URLSearchParams(window.location.search);
    const previewLanguage = query.get("e1-lang") ??
      (query.get("mock") === "e2" ? query.get("lang") : null);
    if (previewLanguage === "es" || previewLanguage === "en") return previewLanguage;
  }
  const saved = localStorage.getItem(languageStorageKey);
  return saved === "es" || saved === "en" ? saved : detectLanguage();
}

function readTheme(): Theme {
  if (import.meta.env.DEV) {
    const query = new URLSearchParams(window.location.search);
    const previewTheme = query.get("e1-theme") ??
      (query.get("mock") === "e2" ? query.get("theme") : null);
    if (previewTheme === "light" || previewTheme === "dark")
      return previewTheme;
  }
  const saved = localStorage.getItem("miautrix.theme");
  return saved === "light" || saved === "dark" || saved === "system"
    ? saved
    : "system";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(readLanguage);
  const [theme, setThemeState] = useState<Theme>(readTheme);

  const setLanguage = (nextLanguage: Language) => {
    localStorage.setItem(languageStorageKey, nextLanguage);
    setLanguageState(nextLanguage);
  };
  const setTheme = (nextTheme: Theme) => {
    localStorage.setItem(themeStorageKey, nextTheme);
    setThemeState(nextTheme);
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    const applyTheme = () => {
      root.classList.toggle(
        "dark",
        theme === "dark" ||
          (theme === "system" && (mediaQuery?.matches ?? false)),
      );
    };
    applyTheme();
    mediaQuery?.addEventListener("change", applyTheme);
    return () => mediaQuery?.removeEventListener("change", applyTheme);
  }, [theme]);

  const value = useMemo<Preferences>(
    () => ({
      language,
      theme,
      setLanguage,
      setTheme,
      t: (key, params) => translate(language, key, params),
    }),
    [language, theme],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}


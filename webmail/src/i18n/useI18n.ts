import { useContext } from "react";
import {
  detectLanguage,
  languageStorageKey,
  themeStorageKey,
  translate,
  type Preferences,
  type Theme,
} from "./core";
import { PreferencesContext } from "./context";

function readTheme(): Theme {
  const saved = localStorage.getItem(themeStorageKey);
  return saved === "light" || saved === "dark" || saved === "system"
    ? saved
    : "system";
}

export function useI18n(): Preferences {
  const value = useContext(PreferencesContext);
  if (value) return value;

  const language = detectLanguage();
  return {
    language,
    theme: readTheme(),
    setLanguage: (nextLanguage) =>
      localStorage.setItem(languageStorageKey, nextLanguage),
    setTheme: (nextTheme) => localStorage.setItem(themeStorageKey, nextTheme),
    t: (key, params) => translate(language, key, params),
  };
}

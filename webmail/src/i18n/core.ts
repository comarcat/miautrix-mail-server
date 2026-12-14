import { en } from "./en";
import { es } from "./es";

export type I18nKey = keyof typeof en;
export type Language = "en" | "es";
export type Theme = "system" | "light" | "dark";
export type TranslationParams = Record<string, string | number>;

export interface Preferences {
  language: Language;
  theme: Theme;
  setLanguage: (language: Language) => void;
  setTheme: (theme: Theme) => void;
  t: (key: I18nKey, params?: TranslationParams) => string;
}

export const languageStorageKey = "miautrix.lang";
export const themeStorageKey = "miautrix.theme";

export function detectLanguage(browserLanguage?: string): Language {
  const language =
    browserLanguage ??
    (typeof navigator === "undefined" ? "en" : navigator.language);
  return language.toLowerCase().startsWith("es") ? "es" : "en";
}

export function translate(
  language: Language,
  key: I18nKey,
  params?: TranslationParams,
): string {
  const catalog = language === "es" ? es : en;
  const message = catalog[key] ?? en[key] ?? String(key);
  if (!params) return message;
  return message.replace(/\{(\w+)\}/g, (token, name: string) =>
    String(params[name] ?? token),
  );
}

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en } from './en';
import { es } from './es';

type Catalog = typeof en;
export type I18nKey = keyof Catalog;
export type Language = 'en' | 'es';
export type Theme = 'system' | 'light' | 'dark';
const languageKey = 'miautrix.lang';
const themeKey = 'miautrix.theme';
export function detectLanguage(browserLanguage = typeof navigator === 'undefined' ? 'en' : navigator.language): Language {
  return browserLanguage.toLowerCase().startsWith('es') ? 'es' : 'en';
}
export function translate(language: Language, key: I18nKey): string {
  return (language === 'es' ? es : en)[key] ?? en[key];
}
interface Preferences { language: Language; theme: Theme; setLanguage: (value: Language) => void; setTheme: (value: Theme) => void; t: (key: I18nKey) => string }
const Context = createContext<Preferences | null>(null);
export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const stored = localStorage.getItem(languageKey);
    return stored === 'es' || stored === 'en' ? stored : detectLanguage();
  });
  const [theme, setThemeState] = useState<Theme>(() => {
    const stored = localStorage.getItem(themeKey);
    return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
  });
  const setLanguage = (value: Language) => { localStorage.setItem(languageKey, value); setLanguageState(value); };
  const setTheme = (value: Theme) => { localStorage.setItem(themeKey, value); setThemeState(value); };
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  useEffect(() => {
    const root = document.documentElement;
    const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const apply = () => root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && (media?.matches ?? false)));
    apply();
    media?.addEventListener('change', apply);
    return () => media?.removeEventListener('change', apply);
  }, [theme]);
  const value = useMemo(() => ({ language, theme, setLanguage, setTheme, t: (key: I18nKey) => translate(language, key) }), [language, theme]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useI18n(): Preferences {
  const value = useContext(Context);
  if (value) return value;
  const language = detectLanguage();
  return {
    language, theme: 'system', t: (key: I18nKey) => translate(language, key),
    setLanguage: (next: Language) => localStorage.setItem(languageKey, next),
    setTheme: (next: Theme) => localStorage.setItem(themeKey, next),
  };
}

import { useEffect, useState } from "react";
import {
  CalendarDays,
  ContactRound,
  LogOut,
  Mail,
  MailPlus,
  Moon,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { brand } from "../brand";
import { useI18n } from "../i18n";
import type { ReactNode } from "react";

type Section = "mail" | "contacts" | "calendar" | "settings";
const links = [
  { id: "mail", icon: Mail, key: "nav.mail" },
  { id: "contacts", icon: ContactRound, key: "nav.contacts" },
  { id: "calendar", icon: CalendarDays, key: "nav.calendar" },
  { id: "settings", icon: Settings, key: "nav.settings" },
] as const;
export function AppShell({
  active,
  onNavigate,
  onCompose,
  email,
  onSignOut,
  children,
}: {
  active: Section;
  onNavigate: (section: Section) => void;
  onCompose: () => void;
  email: string;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const { t, theme, setTheme, language, setLanguage } = useI18n();
  const [accountOpen, setAccountOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768);
  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <img src={brand.logo} alt="" />
          <strong>{brand.name}</strong>
        </div>
        <nav className="desktop-nav" aria-label="Main Navigation">
          {links.map(({ id, icon: Icon, key }) => (
            <button
              key={id}
              className={active === id ? "active" : ""}
              onClick={() => onNavigate(id)}
            >
              <Icon size={18} />
              {t(key)}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="compose-header-action"
          onClick={onCompose}
        >
          <MailPlus size={18} aria-hidden="true" />
          <span>{t("nav.newMessage")}</span>
        </button>
        <div className="header-tools">
          {searchOpen && (
            <input
              autoFocus
              className="header-search"
              aria-label={t("nav.search")}
              placeholder={t("nav.search")}
            />
          )}
          <button
            className="icon-action search-toggle"
            aria-label={t("nav.search")}
            onClick={() => setSearchOpen(!searchOpen)}
          >
            <Search size={18} />
          </button>
          <button
            className="icon-action"
            aria-label={t("nav.theme")}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="account-menu">
            <button
              className="account-trigger"
              aria-label={t("nav.account")}
              onClick={() => setAccountOpen(!accountOpen)}
            >
              <span className="account-avatar">
                {email.charAt(0).toUpperCase()}
              </span>
              <span className="account-email">{email}</span>
            </button>
            {accountOpen && (
              <div className="account-popover">
                <label>
                  {t("language")}
                  <select
                    aria-label={t("language")}
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as "es" | "en")}
                  >
                    <option value="es">{t("language.es")}</option>
                    <option value="en">{t("language.en")}</option>
                  </select>
                </label>
                <label>
                  {t("nav.theme")}
                  <select
                    aria-label={t("nav.theme")}
                    value={theme}
                    onChange={(e) => setTheme(e.target.value as typeof theme)}
                  >
                    <option value="system">{t("theme.system")}</option>
                    <option value="light">{t("theme.light")}</option>
                    <option value="dark">{t("theme.dark")}</option>
                  </select>
                </label>
                <button className="signout-action" onClick={onSignOut}>
                  <LogOut size={16} />
                  {t("nav.signOut")}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="app-content">{children}</main>
      {isMobile && (
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {links.map(({ id, icon: Icon, key }) => (
            <button
              key={id}
              aria-current={active === id ? "page" : undefined}
              className={active === id ? "active" : ""}
              onClick={() => onNavigate(id)}
            >
              <Icon size={20} />
              <span>{t(key)}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

import { useState } from "react";
import { brand } from "../../brand";
import { PwaInstallPrompt } from "../../components/pwa/PwaInstallPrompt";
import { shellIcons as icons } from "../../components/ui/icons";
import { useCompactLayout } from "../useCompactLayout";
import { useI18n } from "../../i18n";
import type { BeforeInstallPromptEvent } from "../../pwa/types";

export type ShellTab = "inbox" | "compose" | "contacts" | "calendar" | "rules";

const tabs = [
  { id: "inbox", key: "nav.mail", icon: icons.mail },
  { id: "contacts", key: "nav.contacts", icon: icons.contacts },
  { id: "calendar", key: "nav.calendar", icon: icons.calendar_month },
  { id: "rules", key: "nav.settings", icon: icons.tune },
] as const;

type PwaStatus = {
  show: boolean;
  prompt: BeforeInstallPromptEvent | null;
  ios: boolean;
  standalone: boolean;
  isOnline: boolean;
  install: () => void;
  dismiss: () => void;
};

type TopBarProps = {
  activeTab: ShellTab;
  email: string;
  folderTitle: string;
  unreadCount: number;
  onNavigate: (tab: ShellTab) => void;
  onSignOut: () => void;
  onOpenDrawer: () => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  pwa: PwaStatus;
  showMobileHeader: boolean;
  mobileInboxFilter: "all" | "unread" | "attachments" | "flagged";
  onMobileInboxFilterChange: (filter: "all" | "unread" | "attachments" | "flagged") => void;
};

function AccountMenu({
  email,
  onSignOut,
}: Pick<TopBarProps, "email" | "onSignOut">) {
  const { t, theme, setTheme, language, setLanguage } = useI18n();
  return (
    <div className="grid w-56 gap-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-3 text-left shadow-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
      <div className="truncate font-mono text-mono-sm">{email}</div>
      <label className="grid gap-1 text-label-sm">
        {t("language")}
        <select
          value={language}
          onChange={(event) => setLanguage(event.target.value as "es" | "en")}
        >
          <option value="es">{t("language.es")}</option>
          <option value="en">{t("language.en")}</option>
        </select>
      </label>
      <label className="grid gap-1 text-label-sm">
        {t("nav.theme")}
        <select
          value={theme}
          onChange={(event) => setTheme(event.target.value as typeof theme)}
        >
          <option value="system">{t("theme.system")}</option>
          <option value="light">{t("theme.light")}</option>
          <option value="dark">{t("theme.dark")}</option>
        </select>
      </label>
      <button
        type="button"
        onClick={onSignOut}
        className="flex items-center gap-2 text-left"
      >
        <icons.logout size={16} />
        {t("nav.signOut")}
      </button>
    </div>
  );
}

function Avatar({ email }: { email: string }) {
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-light-primary-container font-label text-label-md text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">
      {email.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function TopBar(props: TopBarProps) {
  const {
    activeTab,
    email,
    folderTitle,
    unreadCount,
    onNavigate,
    onSignOut,
    onOpenDrawer,
    searchQuery,
    onSearchQueryChange,
    pwa,
    showMobileHeader,
      mobileInboxFilter,
      onMobileInboxFilterChange,
  } = props;
  const { t, theme, setTheme, language } = useI18n();
  const mobileFilterChips: Array<[TopBarProps["mobileInboxFilter"], string]> = language === "es"
    ? [["all", "Todos"], ["unread", "No leídos"], ["attachments", "Adjuntos"], ["flagged", "Banderas"]]
    : [["all", "All"], ["unread", "Unread"], ["attachments", "Attachments"], ["flagged", "Flagged"]];
  const mockInstallScreen = import.meta.env.DEV && new URLSearchParams(window.location.search).get("screen") === "27";
  const isCompact = useCompactLayout();
  const [menuOpen, setMenuOpen] = useState<"none" | "account" | "pwa">(() => mockInstallScreen && !isCompact ? "pwa" : "none");
  const [mobilePwaOpen, setMobilePwaOpen] = useState(() => mockInstallScreen && isCompact);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const active = (tab: ShellTab) =>
    activeTab === tab || (tab === "inbox" && activeTab === "compose");
  const navigate = (tab: ShellTab) => {
    onNavigate(tab);
    setMenuOpen("none");
  };
  const logo = (
    <a
      href="#correo"
      onClick={(event) => {
        event.preventDefault();
        navigate("inbox");
      }}
      aria-label="Miautrix Mail Inicio"
      className="flex shrink-0 items-center gap-gutter-sm rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
    >
      <img className="h-7 w-7 object-contain" src={brand.logo} alt="" />
      <span className="font-headline text-title-md tracking-tight text-light-primary dark:text-dark-primary">
        MIAUTRIX
      </span>
    </a>
  );
  const search = (
    <form
      role="search"
      onSubmit={(event) => event.preventDefault()}
      className="flex w-full items-center gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-xs transition-colors focus-within:border-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:focus-within:border-dark-primary"
    >
      <icons.search
        size={18}
        className="shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant"
      />
      <input
        value={searchQuery}
        onChange={(event) => onSearchQueryChange(event.target.value)}
        aria-label={t("nav.search")}
        placeholder={t("nav.searchPlaceholder")}
        className="w-full border-0 bg-transparent p-0 font-body text-body-md outline-none placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant"
      />
    </form>
  );
  const statusLabel = pwa.standalone
    ? t("pwa.installedStatus")
    : pwa.isOnline
      ? t("pwa.onlineStatus")
      : t("pwa.offlineStatus");

  return (
    <>
      <header className="z-20 hidden h-14 shrink-0 items-center justify-between gap-gutter-lg border-b border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest desk:flex">
        <div className="flex shrink-0 items-center gap-6">
          {logo}
          <nav
            aria-label={t("nav.mainNavigation")}
            className="flex items-center gap-gutter-xs"
          >
            {tabs.map(({ id, key, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={active(id) ? "page" : undefined}
                onClick={() => navigate(id)}
                className={`inline-flex items-center gap-gutter-xs rounded px-gutter-md py-gutter-xs font-label text-label-lg transition-colors duration-state-change ${active(id) ? "bg-light-surface-container-high text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary" : "text-light-on-surface-variant hover:bg-light-surface-container-low dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-low"}`}
              >
                <Icon size={18} />
                <span>{t(key)}</span>
              </button>
            ))}
          </nav>
        </div>
        <div className="mx-gutter-lg flex min-w-48 max-w-md flex-1">
          {search}
        </div>
        <div className="flex shrink-0 items-center gap-gutter-sm">
          <button
            type="button"
            aria-label={t("nav.theme")}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="rounded p-2 text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
          >
            {theme === "dark" ? (
              <icons.light_mode size={18} />
            ) : (
              <icons.dark_mode size={18} />
            )}
          </button>
          <div className="relative">
            <button
              type="button"
              aria-label={pwa.show ? t("pwa.installTitle") : statusLabel}
              title={pwa.show ? t("pwa.installTitle") : statusLabel}
              onClick={() => setMenuOpen(menuOpen === "pwa" ? "none" : "pwa")}
              className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface-variant"
            >
              <icons.install_desktop size={15} />
              PWA
              {!pwa.show && (
                <span
                  className={`h-2 w-2 rounded-full ${pwa.isOnline ? "bg-light-secondary dark:bg-dark-secondary" : "bg-light-error dark:bg-dark-error"}`}
                />
              )}
            </button>
            {menuOpen === "pwa" && (
              <div className="absolute right-0 top-10 z-50 w-80 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-3 shadow-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
                {pwa.show ? (
                  <PwaInstallPrompt
                    installPrompt={pwa.prompt}
                    ios={pwa.ios}
                    onInstall={pwa.install}
                    onDismiss={pwa.dismiss}
                  />
                ) : (
                  <p role="status">{statusLabel}</p>
                )}
              </div>
            )}
          </div>
          <div className="h-5 w-px bg-light-outline-variant dark:bg-dark-outline-variant" />
          <div className="relative">
            <button
              type="button"
              aria-label={t("nav.account")}
              onClick={() =>
                setMenuOpen(menuOpen === "account" ? "none" : "account")
              }
              className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
            >
              <Avatar email={email} />
              <span className="max-w-40 truncate font-mono text-mono-sm">
                {email}
              </span>
              <icons.expand_more size={15} />
            </button>
            {menuOpen === "account" && (
              <div className="absolute right-0 top-10 z-50">
                <AccountMenu email={email} onSignOut={onSignOut} />
              </div>
            )}
          </div>
        </div>
      </header>

      {showMobileHeader && <header className="sticky top-0 z-20 flex min-h-[92px] shrink-0 flex-col gap-gutter-sm border-b border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest desk:hidden">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex min-w-0 items-center gap-gutter-sm">
            <button
              type="button"
              aria-label={t("mail.openFolders")}
              onClick={onOpenDrawer}
              className="inline-flex h-10 w-10 items-center justify-center rounded hover:bg-light-surface-container-low"
            >
              <icons.menu size={22} />
            </button>
            <div className="flex min-w-0 items-center gap-gutter-xs">
              <img
                className="h-6 w-6 shrink-0 object-contain"
                src={brand.logo}
                alt=""
              />
              <h1 className="m-0 truncate font-headline text-title-md text-light-primary dark:text-dark-primary">
                {folderTitle}
              </h1>
              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-light-primary-container px-gutter-xs font-label text-label-sm tabular-nums text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">
                {unreadCount}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-gutter-xs">
            <button
              type="button"
              aria-label={t("nav.search")}
              onClick={() => setMobileSearchOpen((open) => !open)}
              className="inline-flex h-9 w-9 items-center justify-center rounded hover:bg-light-surface-container-low"
            >
              <icons.search size={20} />
            </button>
            {pwa.show && <>
              <button
                type="button"
                aria-label={t("pwa.installTitle")}
                onClick={() => setMobilePwaOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded hover:bg-light-surface-container-low"
              >
                <icons.install_desktop size={19} />
              </button>
              {mobilePwaOpen && <PwaInstallPrompt presentation="sheet" installPrompt={pwa.prompt} ios={pwa.ios} onInstall={pwa.install} onDismiss={() => { setMobilePwaOpen(false); pwa.dismiss(); }} />}
            </>}
            <div className="relative desk:hidden">
              <button
                type="button"
                aria-label={t("nav.account")}
                onClick={() =>
                  setMenuOpen(menuOpen === "account" ? "none" : "account")
                }
              >
                <Avatar email={email} />
              </button>
              {menuOpen === "account" && (
                <div className="absolute right-0 top-10 z-50">
                  <AccountMenu email={email} onSignOut={onSignOut} />
                </div>
              )}
            </div>
          </div>
        </div>
        <nav className="flex min-h-7 shrink-0 items-center gap-gutter-sm overflow-x-auto" role="tablist" aria-label={language === "es" ? "Filtros rápidos" : "Quick filters"}>{mobileFilterChips.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={mobileInboxFilter === key} onClick={() => onMobileInboxFilterChange(key)} className={`h-7 shrink-0 rounded-full px-gutter-md py-gutter-xs font-label text-label-md ${mobileInboxFilter === key ? "bg-light-primary-container text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary" : "bg-light-surface-container-high text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant"}`}>{label}</button>)}</nav>
        {mobileSearchOpen && <div className="pb-gutter-xs">{search}</div>}
      </header>}
    </>
  );
}

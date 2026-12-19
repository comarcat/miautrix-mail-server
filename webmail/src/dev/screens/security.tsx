import { I18nProvider, useI18n } from "../../i18n";
import { ChangePasswordView } from "../../components/ChangePasswordView";
import { DeviceSettings } from "../../components/DeviceSettings";
import { MfaSecuritySettings } from "../../components/MfaSecuritySettings";
import { SieveRulesView } from "../../components/SieveRulesView";
import { shellIcons } from "../../components/ui/icons";
import { mockUser } from "../fixtures";
import { deviceTokenFixture, mfaEnrollFixture, rulesEditorFixture } from "../fixtures/security";

function SettingsNav() {
  const { t } = useI18n();
  const screen = new URLSearchParams(window.location.search).get("screen");
  const entries = [[t("settings.generalLanguage"), shellIcons.tune], [t("settings.folders"), shellIcons.folder], [t("settings.security"), shellIcons.verified_user], [t("settings.devices"), shellIcons.devices], [t("settings.rules"), shellIcons.filter_alt], [t("settings.signatures"), shellIcons.draw], [t("settings.flagAlerts"), shellIcons.flag]] as const;
  const activeIndex = screen === "21" ? 4 : 2;
  return <aside className="hidden min-h-screen flex-col gap-gutter-xs border-r border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low lg:flex">
    <span className="px-gutter-sm font-label text-label-md text-light-on-surface-variant">{t("settings.sectionHeading")}</span>
    {entries.map(([item, Icon], index) => <div key={item} className={`flex min-h-9 items-center gap-gutter-sm rounded px-gutter-md py-gutter-sm font-body text-body-md ${index === activeIndex ? "bg-light-surface-container-highest text-light-primary" : "text-light-on-surface-variant"}`}><Icon className="size-4 shrink-0" aria-hidden="true" />{item}</div>)}
  </aside>;
}

function AppHeader() {
  const { t, theme, setTheme } = useI18n();
  const nav = [["nav.mail", shellIcons.mail], ["nav.contacts", shellIcons.contacts], ["nav.calendar", shellIcons.calendar_month], ["nav.settings", shellIcons.tune]] as const;
  return <header className="flex h-14 shrink-0 items-center justify-between gap-gutter-lg border-b border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"><div className="flex min-w-0 items-center gap-gutter-xl"><span className="flex shrink-0 items-center gap-gutter-sm"><shellIcons.verified_user className="size-7 text-light-primary" aria-hidden="true" /><span className="font-headline text-title-md tracking-tight text-light-primary">MIAUTRIX</span></span><nav className="hidden items-center gap-gutter-xs font-label text-label-lg text-light-on-surface-variant md:flex" aria-label={t("nav.settings")}>{nav.map(([key, Icon], index) => <span key={key} className={`inline-flex items-center gap-gutter-xs rounded px-gutter-md py-gutter-xs ${index === 3 ? "bg-light-surface-container-high text-light-primary" : ""}`}><Icon className="size-4" aria-hidden="true" />{t(key)}</span>)}</nav></div><div className="flex min-w-0 items-center gap-gutter-sm"><label className="hidden h-9 min-w-52 items-center gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm text-light-on-surface-variant lg:flex"><shellIcons.search className="size-4 shrink-0" aria-hidden="true" /><input className="min-w-0 bg-transparent font-body text-body-sm outline-none" placeholder={t("settings.searchPlaceholder")} aria-label={t("settings.searchPlaceholder")} /></label><button className="hidden size-9 items-center justify-center rounded text-light-on-surface-variant md:inline-flex" type="button" aria-label={t("settings.theme")} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><shellIcons.dark_mode className="size-4" aria-hidden="true" /></button><button className="hidden min-h-9 items-center gap-gutter-xs rounded border border-light-outline-variant px-gutter-sm font-label text-label-sm md:inline-flex" type="button"><shellIcons.install_desktop className="size-4" aria-hidden="true" />PWA</button><span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-label text-label-sm text-light-on-primary">EV</span><span className="hidden max-w-48 truncate font-mono text-mono-sm lg:block">{mockUser.email}</span></div></header>;
}

function SecurityScreenContent() {
  const { t } = useI18n();
  const screen = new URLSearchParams(window.location.search).get("screen");
  const frame = (title: string, description: string, children: React.ReactNode, settings = false) => <div className="min-h-screen bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
    <AppHeader />
    <div className={settings ? "grid min-h-[calc(100vh-56px)] lg:grid-cols-[260px_minmax(0,1fr)]" : ""}>{settings && <SettingsNav />}<main className="min-w-0 bg-light-surface-container-lowest p-gutter-xl dark:bg-dark-surface-container-lowest"><div className="flex w-full max-w-[896px] flex-col gap-gutter-xl">{title && <header><h1 className="font-headline text-headline-md text-light-primary dark:text-dark-primary">{title}</h1><p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{description}</p></header>}{children}</div></main></div>
  </div>;

  if (screen === "16") return <div className="flex min-h-screen flex-col bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface"><header className="flex h-14 shrink-0 items-center justify-between gap-gutter-md border-b border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"><h1 className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("mfa.headerTitle")}</h1><span className="font-mono text-mono-sm">{mockUser.email}</span></header><main className="flex flex-1 items-center justify-center p-gutter-xl"><MfaSecuritySettings initialSetup={mfaEnrollFixture.setup} initialRecoveryCodes={mfaEnrollFixture.recoveryCodes} /></main></div>;
  if (screen === "18") return <div className="min-h-screen bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface"><DeviceSettings username={mockUser.email} initialToken={deviceTokenFixture.token} initialDeviceName={deviceTokenFixture.name} /></div>;
  if (screen === "21") return <div className="min-h-screen bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface"><AppHeader /><div className="grid min-h-[calc(100vh-56px)] lg:grid-cols-[260px_minmax(0,1fr)]"><SettingsNav /><SieveRulesView screenMode="rules" mailboxId="mb-elena" currentUserEmail={mockUser.email} initialRules={rulesEditorFixture} onRulesChanged={() => undefined} /></div></div>;
  return frame(t("password.sessionsTitle"), t("password.sessionsDescription"), <><ChangePasswordView required={false} onChanged={async () => undefined} /><section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" aria-labelledby="sessions-card-title"><h2 id="sessions-card-title" className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("password.sessionsHeading")}</h2><p className="mt-gutter-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("password.sessionsUnavailable")}</p></section></>, true);
}

export function SecurityScreenshotScreen() {
  return <I18nProvider><SecurityScreenContent /></I18nProvider>;
}

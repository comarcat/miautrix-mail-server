import { Select } from "../ui";
import { shellIcons } from "../ui/icons";
import type { SieveFilterRule } from "../../types";
import { useI18n } from "../../i18n";

type Props = {
  language: string;
  setLanguage: (language: "es" | "en") => void;
  theme: string;
  setTheme: (theme: "light" | "dark" | "system") => void;
  refreshInterval: string;
  setRefreshInterval: (interval: string) => void;
  rule?: SieveFilterRule;
  openSection: (section: string) => void;
};

export function SettingsLayout({ section, children }: { section: string; children: React.ReactNode }) {
  const { t } = useI18n();
  const links = [["generalLanguage", "settings", "settings.generalLanguage"], ["security", "verified_user", "settings.security"], ["devices", "devices", "settings.devices"], ["rules", "filter_alt", "settings.rules"], ["signatures", "draw", "settings.signatures"], ["flagAlerts", "flag", "settings.flagAlerts"], ["folders", "folder", "settings.folders"]];
  return <div className="settings-page min-h-full bg-light-surface text-light-on-surface"><div className="flex-1 grid grid-cols-[260px_1fr] min-h-screen"><aside className="border-r border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm min-h-screen"><span className="px-gutter-sm font-label text-label-md text-light-on-surface-variant">{t("settings.title")}</span><nav aria-label={t("settings.preferences")}><ul className="flex flex-col gap-gutter-xs">{links.map(([key, icon, label]) => { const Glyph = shellIcons[icon as keyof typeof shellIcons]; return <li key={key}><a href={`#settings-${key}`} aria-current={section === key ? "page" : undefined} className={`flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded ${section === key ? "bg-light-surface-container-highest text-light-primary font-label text-label-lg" : "text-light-on-surface-variant hover:bg-light-surface-container font-body text-body-md"}`}><Glyph className="size-5" aria-hidden="true" /><span>{t(label as "settings.generalLanguage")}</span></a></li>; })}</ul></nav></aside>{children}</div></div>;
}

/** Stitch 11/12 settings content, rendered inside the production App/Shell. */
export function GeneralSettings({ language, setLanguage, theme, setTheme, refreshInterval, setRefreshInterval, rule, openSection }: Props) {
  const { t } = useI18n();
  const GlyphDrag = shellIcons.drag_indicator;
  return <>
    <main className="hidden md:block p-gutter-xl bg-light-surface-container-lowest">
    <div className="max-w-3xl flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-md">
        <div><h1 className="font-headline text-headline-md text-light-primary">{t("settings.generalLanguage")}</h1><p className="font-body text-body-md text-light-on-surface-variant">{t("settings.generalDescription")}</p></div>
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low divide-y divide-light-outline-variant">
          <div className="p-gutter-lg flex items-center justify-between gap-gutter-md"><div><span className="font-body text-title-sm text-light-on-surface block">{t("settings.interfaceLanguage")}</span><span className="font-body text-body-sm text-light-on-surface-variant">{t("settings.interfaceLanguageDescription")}</span></div><Select aria-label={t("settings.interfaceLanguage")} value={language} onChange={(event) => setLanguage(event.target.value as "es" | "en")}><option value="es">{t("language.es")}</option><option value="en">{t("language.en")}</option></Select></div>
          <div className="p-gutter-lg flex items-center justify-between gap-gutter-md"><div><span className="font-body text-title-sm text-light-on-surface block">{t("settings.visualTheme")}</span><span className="font-body text-body-sm text-light-on-surface-variant">{t("settings.visualThemeDescription")}</span></div><div className="inline-flex rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xs gap-gutter-xs">{(["light", "dark", "system"] as const).map((value) => <button type="button" key={value} aria-pressed={theme === value} onClick={() => setTheme(value)} className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm ${theme === value ? "bg-light-primary-container text-light-on-primary" : "text-light-on-surface-variant"}`}>{t(`theme.${value}` as "theme.light" | "theme.dark" | "theme.system")}</button>)}</div></div>
          <div className="p-gutter-lg flex items-center justify-between gap-gutter-md"><div><span className="font-body text-title-sm text-light-on-surface block">{t("settings.refreshInterval")}</span><span className="font-body text-body-sm text-light-on-surface-variant">{t("settings.refreshDescription")}</span></div><Select aria-label={t("settings.refreshInterval")} value={refreshInterval} onChange={(event) => setRefreshInterval(event.target.value)}><option value="1m">{t("settings.oneMinute")}</option><option value="5m">{t("settings.fiveMinutes")}</option><option value="15m">{t("settings.fifteenMinutes")}</option><option value="off">{t("settings.off")}</option></Select></div>
        </div>
      </section>
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between"><div><h2 className="font-headline text-title-lg text-light-primary">{t("settings.recentRules")}</h2><p className="font-body text-body-sm text-light-on-surface-variant">{t("settings.recentRulesDescription")}</p></div><button type="button" onClick={() => openSection("rules")} className="px-gutter-md py-gutter-xs rounded bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-90">{t("settings.recentRulesNew")}</button></div>
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low divide-y divide-light-outline-variant"><div className="p-gutter-md flex items-center justify-between gap-gutter-md"><div className="flex items-center gap-gutter-md"><GlyphDrag className="size-5 text-light-on-surface-variant" aria-hidden="true"/><div className="flex flex-col"><span className="font-body text-title-sm text-light-on-surface">{rule?.name ?? t("settings.sampleRuleName")}</span><span className="font-mono text-mono-sm text-light-on-surface-variant">{t("settings.sampleRuleDescription")}</span></div></div><div className="flex items-center gap-gutter-sm"><button type="button" onClick={() => openSection("rules")} aria-label={t("rules.edit")} className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm">{t("rules.edit")}</button><button type="button" aria-label={t("rules.delete")} className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error font-label text-label-sm">{t("rules.delete")}</button></div></div></div>
      </section>
    </div>
    </main>
  </>;
}


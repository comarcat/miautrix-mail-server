import React, { useEffect, useState } from "react";
import type { MailSignature, SieveFilterRule } from "../types";
import { webmailClient } from "./WebmailApiClient";
import { readWorkHours, writeWorkHours } from "./workHours";
import { SieveScriptSettings } from "./SieveScriptSettings";
import { MfaSecuritySettings } from "./MfaSecuritySettings";
import { DeviceSettings } from "./DeviceSettings";
import { useI18n } from "../i18n";
import { FolderSettings } from "./settings/FolderSettings";
import { OutOfOfficeSettings } from "./settings/OutOfOfficeSettings";
import { ConnectedDevicesCard } from "./settings/ConnectedDevicesCard";
import { sanitizeSignatureHtml } from "./settings/signaturePreview";
import { Chip, Select, Switch } from "./ui";
import { ChangePasswordView } from "./ChangePasswordView";
import { ConfirmDialog } from "./ui";
import { StitchSettingsContent, StitchSettingsLayout } from "./settings/StitchSettingsContent";
import { StitchSignaturePanel } from "./settings/StitchSignaturePanel";
import type { Mailbox } from "../types";
import { Flag, Folder, ListFilter, PenLine, Settings2, ShieldCheck, Smartphone } from "lucide-react";

const FLAG_COLORS = ["red", "blue", "green", "orange", "purple"] as const;
const FLAG_SWATCH_CLASSES: Record<FlagColor, string> = {
  red: "bg-light-flag-red dark:bg-dark-flag-red",
  blue: "bg-light-flag-blue dark:bg-dark-flag-blue",
  green: "bg-light-flag-green dark:bg-dark-flag-green",
  orange: "bg-light-flag-orange dark:bg-dark-flag-orange",
  purple: "bg-light-flag-purple dark:bg-dark-flag-purple",
};
const WORK_DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 0] as const;
type FlagColor = (typeof FLAG_COLORS)[number];

interface FlagAlertConfig {
  enabled: boolean;
  title: string;
  message: string;
}

interface SieveRulesViewProps {
  initialRules: SieveFilterRule[];
  mailboxId: string;
  currentUserEmail: string;
  onRulesChanged: (rules: SieveFilterRule[]) => void;
}

export const SieveRulesView: React.FC<SieveRulesViewProps> = ({
  initialRules,
  mailboxId,
  currentUserEmail,
  onRulesChanged,
}) => {
  const { language, setLanguage, theme, setTheme, t } = useI18n();
  const mockScreen = import.meta.env.DEV && new URLSearchParams(window.location.search).get("mock") === "1"
    ? window.localStorage.getItem("miautrix_webmail_visual_screen")
    : null;
  const [activeSettingsSection, setActiveSettingsSection] = useState<string | null>(() => {
    if (mockScreen === "20") return "signatures";
    if (mockScreen === "25") return "folders";
    return typeof window.matchMedia === "function" && window.matchMedia("(max-width: 767px)").matches ? null : "generalLanguage";
  });
  const focusedScreen = mockScreen === "20" || mockScreen === "25";
  const mobileSettingsMock = mockScreen === "12";
  const [rules, setRules] = useState<SieveFilterRule[]>(initialRules);
  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleField, setNewRuleField] = useState<
    "from" | "subject" | "to" | "header"
  >("subject");
  const [newRuleValue, setNewRuleValue] = useState("");
  const [newRuleAction, setNewRuleAction] = useState<
    "fileinto" | "redirect" | "reject" | "addflag" | "discard"
  >("fileinto");
  const [newRuleTarget, setNewRuleTarget] = useState("");
  const [refreshInterval, setRefreshInterval] = useState(() => {
    const stored = window.localStorage.getItem(
      "miautrix_webmail_refresh_interval",
    );
    return stored ? (stored as any) : "5m";
  });
  const [workHours, setWorkHours] = useState(() => readWorkHours());
  const [flagAlerts, setFlagAlerts] = useState<
    Record<FlagColor, FlagAlertConfig>
  >(() =>
    FLAG_COLORS.reduce(
      (acc, color) => {
        acc[color] = {
          enabled: false,
          title: t(`settings.flag.${color}` as "settings.flag.red" | "settings.flag.blue" | "settings.flag.green" | "settings.flag.orange" | "settings.flag.purple"),
          message: "",
        };
        return acc;
      },
      {} as Record<FlagColor, FlagAlertConfig>,
    ),
  );
  const [isSavingFlagAlerts, setIsSavingFlagAlerts] = useState(false);
  const [signatures, setSignatures] = useState<MailSignature[]>([]);
  const [signatureName, setSignatureName] = useState(() => mockScreen === "20" ? "Corporativa Miautrix" : "");
  const [signatureContent, setSignatureContent] = useState(() => mockScreen === "20" ? "Elena Vargas\nArquitectura de Plataformas · Miautrix Secure Mail\n+34 612 340 891" : "");
  const [signatureHtml, setSignatureHtml] = useState(() => mockScreen === "20" ? "<p><strong>Elena Vargas</strong><br>Arquitectura de Plataformas · Miautrix Secure Mail<br>+34 612 340 891</p>" : "");
  const [editingSignatureId, setEditingSignatureId] = useState<string | null>(
    null,
  );
  const [signatureDefault, setSignatureDefault] = useState(() => mockScreen === "20");
  const [ruleError, setRuleError] = useState("");
  const [folderOptions, setFolderOptions] = useState<Mailbox[]>([]);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [deleteRuleId, setDeleteRuleId] = useState<string | null>(null);
  const [deleteSignatureId, setDeleteSignatureId] = useState<string | null>(null);

  const loadSignatures = async () => {
    const res = await webmailClient.getSignatures().catch(() => ({ data: [] }));
    setSignatures(res.data);
  };

  const loadRules = async () => {
    if (!mailboxId) return;
    const res = await webmailClient
      .getSieveRules(mailboxId)
      .catch(() => ({ data: [] }));
    setRules(res.data);
    onRulesChanged(res.data);
  };

  useEffect(() => {
    let active = true;
    void webmailClient.getSignatures().then(result => { if (active) setSignatures(result.data); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (mailboxId) void webmailClient.getSieveRules(mailboxId).then(result => { if (active) { setRules(result.data); onRulesChanged(result.data); } }).catch(() => undefined);
    return () => { active = false; };
  }, [mailboxId, onRulesChanged]);

  useEffect(() => {
    if (mailboxId) void webmailClient.getFolders(mailboxId).then(response => setFolderOptions(response.data)).catch(() => setFolderOptions([]));
  }, [mailboxId]);

  useEffect(() => {
    if (!mailboxId) return;

    let cancelled = false;
    webmailClient
      .getFlagAlerts(mailboxId)
      .then((res) => {
        if (cancelled) return;

        setFlagAlerts((prev) => {
          const next = { ...prev };
          for (const item of res.data) {
            const color = (item.color ?? item.flagColor) as
              | FlagColor
              | undefined;
            if (!color || !FLAG_COLORS.includes(color)) continue;

            const raw =
              item.alertConfigurationJson ??
              item.alert_configuration_json ??
              "{}";
            try {
              next[color] = { ...next[color], ...JSON.parse(raw) };
            } catch {
              next[color] = { ...next[color], message: String(raw) };
            }
          }
          return next;
        });
      })
      .catch(() => {
        // Alert configuration is optional UI state; keep defaults if the endpoint is unavailable.
      });

    return () => {
      cancelled = true;
    };
  }, [mailboxId]);

  const handleRefreshIntervalChange = (val: string) => {
    setRefreshInterval(val);
    window.localStorage.setItem("miautrix_webmail_refresh_interval", val);
    window.dispatchEvent(
      new Event("miautrix:webmail:refresh-interval-changed"),
    );
  };

  // The calendar dims the hours outside this window and scrolls to the start of it.
  const handleWorkHoursChange = (
    start: string,
    end: string,
    workDays = workHours.workDays,
  ) => {
    writeWorkHours(start, end, workDays);
    setWorkHours(readWorkHours());
  };

  const handleWorkDayToggle = (day: number) => {
    const selected = new Set(workHours.workDays);
    if (selected.has(day)) selected.delete(day);
    else selected.add(day);
    const next = [...selected].sort();
    handleWorkHoursChange(workHours.startLabel, workHours.endLabel, next);
  };

  const saveFlagAlerts = async () => {
    if (!mailboxId) return;
    setIsSavingFlagAlerts(true);
    try {
      await Promise.all(
        FLAG_COLORS.map((color) =>
          webmailClient.setFlagAlert(
            mailboxId,
            color,
            JSON.stringify(flagAlerts[color]),
          ),
        ),
      );
    } finally {
      setIsSavingFlagAlerts(false);
    }
  };

  const resetSignatureForm = () => {
    setEditingSignatureId(null);
    setSignatureName("");
    setSignatureContent("");
    setSignatureHtml("");
    setSignatureDefault(false);
  };

  const handleSaveSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signatureName.trim()) return;
    await webmailClient.saveSignature({
      id: editingSignatureId ?? undefined,
      name: signatureName.trim(),
      contentText: signatureContent,
      contentHtml: signatureHtml || undefined,
      isDefault: signatureDefault,
    });
    resetSignatureForm();
    await loadSignatures();
  };

  const handleEditSignature = (signature: MailSignature) => {
    setEditingSignatureId(signature.id);
    setSignatureName(signature.name);
    setSignatureContent(signature.contentText);
    setSignatureHtml(signature.contentHtml ?? "");
    setSignatureDefault(signature.isDefault);
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailboxId || !newRuleName || !newRuleValue) return;
    setRuleError("");

    try {
      const data = {
        name: newRuleName,
        field: newRuleField,
        comparator: "contains",
        value: newRuleValue,
        action: newRuleAction,
        targetFolder: newRuleTarget || folderOptions.find(folder => folder.role === "archive")?.id || folderOptions[0]?.id || "",
        active: editingRuleId ? (rules.find(rule => rule.id === editingRuleId)?.active ?? true) : true,
      } as const;
      if (editingRuleId) await webmailClient.updateSieveRule(mailboxId, editingRuleId, data);
      else await webmailClient.createSieveRule(mailboxId, data);
      setEditingRuleId(null);
      setNewRuleName("");
      setNewRuleValue("");
      await loadRules();
    } catch (err: any) {
      setRuleError(err?.message ?? t("rules.saveError"));
    }
  };

  const toggleRuleActive = async (rule: SieveFilterRule) => {
    if (!mailboxId) return;
    setRuleError("");
    try {
      await webmailClient.setSieveRuleActive(mailboxId, rule.id, !rule.active);
      await loadRules();
    } catch (err: any) {
      setRuleError(err?.message ?? t("rules.updateError"));
    }
  };

  const deleteRule = async (id: string) => {
    if (!mailboxId) return;
    setRuleError("");
    try {
      await webmailClient.deleteSieveRule(mailboxId, id);
      await loadRules();
    } catch (err: any) {
      setRuleError(err?.message ?? t("rules.deleteError"));
    }
  };

  const editRule = (rule: SieveFilterRule) => {
    setEditingRuleId(rule.id); setNewRuleName(rule.name); setNewRuleField(rule.field);
    setNewRuleValue(rule.value); setNewRuleAction(rule.action); setNewRuleTarget(rule.targetFolder ?? "");
  };
  const effectiveRuleTarget = newRuleTarget || folderOptions.find(folder => folder.role === "archive")?.id || folderOptions[0]?.id || "";
  const settingsSections = [
    ["generalLanguage", Settings2], ["folders", Folder], ["security", ShieldCheck],
    ["devices", Smartphone], ["rules", ListFilter], ["signatures", PenLine], ["flagAlerts", Flag],
  ] as const;

  if (mockScreen === "11") return <StitchSettingsLayout section="generalLanguage"><StitchSettingsContent email={currentUserEmail} language={language} setLanguage={setLanguage} theme={theme} setTheme={setTheme} refreshInterval={refreshInterval} setRefreshInterval={handleRefreshIntervalChange} rule={rules[0]} openSection={setActiveSettingsSection} /></StitchSettingsLayout>;
  if (mockScreen === "12") return <div className="settings-page min-h-full bg-light-surface text-light-on-surface"><StitchSettingsContent email={currentUserEmail} language={language} setLanguage={setLanguage} theme={theme} setTheme={setTheme} refreshInterval={refreshInterval} setRefreshInterval={handleRefreshIntervalChange} rule={rules[0]} openSection={setActiveSettingsSection} /></div>;
  if (mockScreen === "25") return <StitchSettingsLayout section="folders"><FolderSettings mailboxId={mailboxId} /></StitchSettingsLayout>;
  if (mockScreen === "20") return <StitchSettingsLayout section="signatures"><div className="p-gutter-xl bg-light-surface-container-lowest"><StitchSignaturePanel signatures={signatures} name={signatureName} content={signatureContent} html={signatureHtml} isDefault={signatureDefault} editingId={editingSignatureId} onName={setSignatureName} onContent={setSignatureContent} onHtml={setSignatureHtml} onDefault={setSignatureDefault} onSave={(event) => void handleSaveSignature(event)} onNew={resetSignatureForm} onEdit={handleEditSignature} onDelete={setDeleteSignatureId} /><OutOfOfficeSettings mailboxId={mailboxId} /><ConfirmDialog open={!!deleteSignatureId} title={t("signature.deleteTitle")} message={t("signature.deleteConfirm")} tone="danger" onCancel={() => setDeleteSignatureId(null)} onConfirm={() => { if (deleteSignatureId) void webmailClient.deleteSignature(deleteSignatureId).then(loadSignatures); setDeleteSignatureId(null); }} /></div></StitchSettingsLayout>;

  return (
    <div className="settings-page min-h-full bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface" data-active-section={activeSettingsSection ?? ""}>
      {mobileSettingsMock && <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-gutter-md border-b border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg py-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest md:hidden"><h1 className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("settings.title")}</h1><span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{currentUserEmail}</span></header>}
      <main className="min-w-0 bg-light-surface-container-lowest px-gutter-lg py-gutter-xl dark:bg-dark-surface-container-lowest md:px-gutter-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-gutter-xl">
          <header className={`${mobileSettingsMock ? "hidden md:flex" : "flex"} flex-col gap-gutter-xs`}>
            <h1 className="font-headline text-headline-lg text-light-primary dark:text-dark-primary">{t("settings.title")}</h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.description")}</p>
          </header>
          <div className="grid min-w-0 gap-gutter-xl lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside className={`settings-section-list rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low ${activeSettingsSection ? "hidden md:block" : "block"}`} aria-label={t("settings.preferences")}>
              {mobileSettingsMock && <div className="mb-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest md:hidden">
                <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.preferences")}</h2>
                <div className="mt-gutter-md flex items-center justify-between gap-gutter-sm"><label htmlFor="mobile-language" className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{t("language")}</label><Select id="mobile-language" className="max-w-40" value={language} onChange={(event) => setLanguage(event.target.value as "es" | "en")}><option value="es">{t("language.es")}</option><option value="en">{t("language.en")}</option></Select></div>
                <div className="mt-gutter-md flex items-center justify-between gap-gutter-sm"><span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{t("nav.theme")}</span><div className="flex overflow-hidden rounded-full border border-light-outline-variant dark:border-dark-outline-variant">{(["light", "dark"] as const).map((option) => <button key={option} type="button" aria-pressed={theme === option} onClick={() => setTheme(option)} className={`min-h-9 px-gutter-md font-label text-label-sm ${theme === option ? "bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}>{t(`theme.${option}` as "theme.light" | "theme.dark")}</button>)}</div></div>
                <div className="mt-gutter-md flex items-center justify-between gap-gutter-sm"><span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{t("settings.pwaNotifications")}</span><Chip className="rounded-full bg-light-secondary-container px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">{t("settings.notificationsActive")}</Chip></div>
              </div>}
              <span className="px-gutter-sm font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t(mobileSettingsMock ? "settings.accountSecurity" : "settings.preferences")}</span>
              <nav className="mt-gutter-sm flex flex-col gap-gutter-xs" aria-label={t("settings.preferences")}>
                {settingsSections.filter(([key]) => !mobileSettingsMock || ["security", "devices", "rules", "signatures"].includes(key)).map(([key, Icon]) => <a key={key} href={`#settings-${key}`} aria-current={activeSettingsSection === key ? "page" : undefined} onClick={() => setActiveSettingsSection(key)} className={`flex min-h-11 items-center gap-gutter-sm rounded px-gutter-md py-gutter-sm font-body text-body-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container ${activeSettingsSection === key ? "bg-light-surface-container-high text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}><Icon className="size-5 shrink-0" aria-hidden="true" /><span>{t(`settings.${key}` as "settings.generalLanguage" | "settings.folders" | "settings.security" | "settings.devices" | "settings.rules" | "settings.signatures" | "settings.flagAlerts")}</span></a>)}
              </nav>
              {mobileSettingsMock && <button type="button" className="mt-gutter-lg flex min-h-11 w-full items-center rounded px-gutter-md font-label text-label-md text-light-error dark:text-dark-error md:hidden" onClick={() => void webmailClient.logout().finally(() => window.location.reload())}>{t("nav.signOut")}</button>}
            </aside>
            <div className={`settings-section-content min-w-0 flex-col gap-gutter-xl ${activeSettingsSection ? "flex" : "hidden md:flex"}`}>
          <>
          <button type="button" className="settings-back inline-flex min-h-11 items-center gap-gutter-sm self-start rounded border border-light-outline-variant px-gutter-md font-label text-label-md dark:border-dark-outline-variant md:hidden" onClick={() => setActiveSettingsSection(null)}>{t("settings.backToSections")}</button>
          <section id="settings-security" className={activeSettingsSection === "security" ? "" : "hidden"} aria-label={t("settings.security")}>
            <ChangePasswordView required={false} onChanged={async () => undefined} />
            <MfaSecuritySettings />
          </section>
          <div id="settings-folders" className={activeSettingsSection === "folders" ? "" : "hidden"}><FolderSettings mailboxId={mailboxId} /></div>
          <section id="settings-rules" className={["rules", "generalLanguage", "signatures", "flagAlerts"].includes(activeSettingsSection ?? "") ? "" : "hidden"} aria-label={t("settings.rules")}>
          <header id="settings-ruleHeading" className={`mb-gutter-md flex flex-col gap-gutter-xs ${activeSettingsSection === "rules" ? "" : "hidden"}`}>
            <h2 className="font-headline text-headline-md text-light-primary dark:text-dark-primary">{t("rules.pageTitle")}</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("rules.pageDescription")}</p>
          </header>
          <details className={`card ${activeSettingsSection === "rules" ? "" : "hidden"}`} id="settings-sieveScripts">
            <summary>{t("settings.advancedScripts")}</summary>
            <SieveScriptSettings mailboxId={mailboxId} />
          </details>

          <section id="settings-generalLanguage" className={`${activeSettingsSection === "generalLanguage" ? "flex" : "hidden"} min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest`} aria-labelledby="preferences-heading">
            <div><h2 id="preferences-heading" className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("settings.generalLanguage")}</h2><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.generalDescription")}</p></div>
            <div className="grid gap-gutter-md border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant sm:grid-cols-[minmax(0,1fr)_240px] sm:items-center"><div><label htmlFor="settings-language" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("settings.interfaceLanguage")}</label><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.interfaceLanguageDescription")}</p></div><Select id="settings-language" aria-label={t("language")} value={language} onChange={(event) => setLanguage(event.target.value as "es" | "en")}><option value="es">{t("language.es")}</option><option value="en">{t("language.en")}</option></Select></div>
            <div className="grid gap-gutter-md border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant sm:grid-cols-[minmax(0,1fr)_240px] sm:items-center"><div><span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("settings.visualTheme")}</span><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.visualThemeDescription")}</p></div><div role="group" aria-label={t("nav.theme")} className="grid grid-cols-3 rounded border border-light-outline-variant p-1 dark:border-dark-outline-variant">{(["light", "dark", "system"] as const).map((option) => <button key={option} type="button" aria-pressed={theme === option} onClick={() => setTheme(option)} className={`min-h-9 rounded px-gutter-sm font-label text-label-sm ${theme === option ? "bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}>{t(`theme.${option}` as "theme.light" | "theme.dark" | "theme.system")}</button>)}</div></div>
            {mockScreen === "11" && <div className="grid gap-gutter-md border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant sm:grid-cols-[minmax(0,1fr)_240px] sm:items-center"><div><label htmlFor="settings-refresh" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("settings.refreshInterval")}</label><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.refreshDescription")}</p></div><Select id="settings-refresh" aria-label={t("settings.refreshInterval")} value={refreshInterval} onChange={(event) => handleRefreshIntervalChange(event.target.value)}><option value="off">{t("settings.off")}</option><option value="1m">{t("settings.oneMinute")}</option><option value="5m">{t("settings.fiveMinutes")}</option><option value="15m">{t("settings.fifteenMinutes")}</option><option value="30m">{t("settings.thirtyMinutes")}</option></Select></div>}
          </section>

          <div id="settings-generalSettings" className={`${activeSettingsSection === "generalLanguage" && mockScreen !== "11" ? "flex" : "hidden"} min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest`}>
            <h3 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">
              {t("settings.generalSettings")}
            </h3>
            <div className="grid min-w-0 gap-gutter-sm sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
              <div>
                <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {t("settings.refreshInterval")}
                </label>
              </div>
                <Select
                className="min-h-11 w-full max-w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest sm:max-w-56"
                value={refreshInterval}
                onChange={(e) => handleRefreshIntervalChange(e.target.value)}
              >
                <option value="off">{t("settings.off")}</option>
                <option value="1m">{t("settings.oneMinute")}</option>
                <option value="5m">{t("settings.fiveMinutes")}</option>
                <option value="15m">{t("settings.fifteenMinutes")}</option>
                <option value="30m">{t("settings.thirtyMinutes")}</option>
                </Select>
            </div>
            <div className="grid min-w-0 gap-gutter-sm sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
              <div>
                <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {t("settings.workingHours")}
                </label>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-gutter-sm">
                <input
                  className="min-h-11 w-full max-w-32 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"
                  type="time"
                  aria-label={t("settings.workStart")}
                  value={workHours.startLabel}
                  onChange={(e) =>
                    handleWorkHoursChange(e.target.value, workHours.endLabel)
                  }
                />
                <span
                  className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  {t("settings.to")}
                </span>
                <input
                  className="min-h-11 w-full max-w-32 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"
                  type="time"
                  aria-label={t("settings.workEnd")}
                  value={workHours.endLabel}
                  onChange={(e) =>
                    handleWorkHoursChange(workHours.startLabel, e.target.value)
                  }
                />
              </div>
            </div>
            <div className="grid min-w-0 gap-gutter-sm sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
              <div>
                <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {t("settings.workDays")}
                </label>
              </div>
              <div className="flex flex-wrap gap-gutter-sm">
                {WORK_DAY_OPTIONS.map((day) => (
                  <label
                    key={day}
                    className="flex items-center gap-1 font-body text-body-sm"
                  >
                    <input
                      type="checkbox"
                      checked={workHours.workDays.includes(day)}
                      onChange={() => handleWorkDayToggle(day)}
                    />
                  {t(`settings.day${day}` as "settings.day0" | "settings.day1" | "settings.day2" | "settings.day3" | "settings.day4" | "settings.day5" | "settings.day6")}
                  </label>
                ))}
              </div>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t("settings.workHoursHint")}
            </p>
          </div>
          {activeSettingsSection === "generalLanguage" && <section className="flex min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" aria-labelledby="settings-recent-rules-title">
            <div><h2 id="settings-recent-rules-title" className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("settings.recentRules")}</h2><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.recentRulesDescription")}</p></div>
            <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">{rules.slice(0, mockScreen === "11" ? 1 : 3).map((rule) => <li key={rule.id} className="flex flex-wrap items-center justify-between gap-gutter-md py-gutter-md"><div className="min-w-0"><p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{rule.name}</p><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t(`rules.${rule.field}` as "rules.from" | "rules.subject" | "rules.toCc" | "rules.header")} {t("rules.contains")} “{rule.value}” → {rule.action === "fileinto" ? `${t("rules.fileIntoFolder")}: ${folderOptions.find((folder) => folder.id === rule.targetFolder)?.name ?? rule.targetFolder}` : t(`rules.action.${rule.action}` as "rules.action.reject" | "rules.action.discard" | "rules.action.addflag" | "rules.action.redirect" | "rules.action.fileinto")}</p></div><a href="#settings-rules" onClick={() => setActiveSettingsSection("rules")} className="inline-flex min-h-11 items-center rounded border border-light-outline-variant px-gutter-md font-label text-label-sm text-light-primary dark:border-dark-outline-variant dark:text-dark-primary">{t("rules.edit")}</a></li>)}</ul>
          </section>}
          <section id="settings-devices" className={activeSettingsSection === "devices" || activeSettingsSection === "generalLanguage" ? "" : "hidden"} aria-label={t("settings.devices")}>
            {activeSettingsSection === "devices" ? <DeviceSettings username={currentUserEmail} /> : <ConnectedDevicesCard />}
          </section>
          <div id="settings-signatures" className={`${activeSettingsSection === "signatures" ? "flex" : "hidden"} min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest`}>
            <div className="flex flex-wrap items-center justify-between gap-gutter-md"><h2 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("settings.signatures")}</h2><button type="button" className="inline-flex min-h-11 items-center rounded bg-light-secondary px-gutter-md font-label text-label-sm text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" onClick={resetSignatureForm}>{t("signature.new")}</button></div>
            <form className="order-2 grid min-w-0 gap-gutter-md" onSubmit={handleSaveSignature}>
              <div className="grid min-w-0 gap-gutter-md sm:grid-cols-2">
                <label className="grid gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("signature.name")}<input className="min-h-11 min-w-0 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md font-body text-body-md text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" value={signatureName} onChange={(e) => setSignatureName(e.target.value)} /></label>
                <label className="grid gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("signature.assignAddress")}<Select disabled aria-label={t("signature.assignAddress")}><option>elena.vargas@miautrix.com</option><option>soporte@miautrix.com</option></Select></label>
              </div>
              <textarea
                className="input-base"
                placeholder={t("signature.plainText")}
                rows={2}
                value={signatureContent}
                onChange={(e) => setSignatureContent(e.target.value)}
              />
              <textarea
                className="input-base"
                placeholder={t("signature.html")}
                rows={3}
                value={signatureHtml}
                onChange={(e) => setSignatureHtml(e.target.value)}
              />
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><p className="mb-gutter-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("signature.preview")}</p><div className="min-h-16 rounded bg-light-surface-container-lowest p-gutter-md font-body text-body-sm text-light-on-surface dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" dangerouslySetInnerHTML={{ __html: sanitizeSignatureHtml(signatureHtml || signatureContent.replace(/\n/g, "<br>")) }} /></div>
              <Switch checked={signatureDefault} onChange={setSignatureDefault} label={t("signature.setDefault")} />
              <div className="flex flex-wrap gap-gutter-sm">
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center justify-center rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary"
                >
                  {editingSignatureId ? t("signature.update") : t("signature.create")}
                </button>
                {editingSignatureId && (
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center justify-center rounded border border-light-outline-variant px-gutter-lg font-label text-label-md dark:border-dark-outline-variant"
                    onClick={resetSignatureForm}
                  >
                    {t("common.cancel")}
                  </button>
                )}
              </div>
            </form>
            <div className="order-1 grid gap-gutter-sm">
              {signatures.length === 0 ? (
                <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t("signature.empty")}
                </div>
              ) : (
                signatures.map((signature) => (
                  <div
                    key={signature.id}
                    className="flex min-w-0 flex-wrap items-start justify-between gap-gutter-md rounded-md border border-light-outline-variant p-gutter-md dark:border-dark-outline-variant"
                  >
                    <div>
                      <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {signature.name}{" "}
                        {signature.isDefault && (
                          <span className="security-badge">{t("signature.default")}</span>
                        )}
                      </div>
                      <div className="mt-gutter-xs font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{signature.isDefault ? "elena.vargas@miautrix.com" : "soporte@miautrix.com"}</div>
                    </div>
                    <div
                      className="flex flex-wrap items-start gap-gutter-xs"
                    >
                      <button
                        type="button"
                        className="inline-flex min-h-11 items-center justify-center rounded border border-light-outline-variant px-gutter-sm font-label text-label-sm dark:border-dark-outline-variant"
                        onClick={() => handleEditSignature(signature)}
                      >
                        {t("rules.edit")}
                      </button>
                      <button
                        type="button"
                        className="inline-flex min-h-11 items-center justify-center rounded border border-light-outline-variant px-gutter-sm font-label text-label-sm dark:border-dark-outline-variant"
                        onClick={async () => {
                          await webmailClient.setDefaultSignature(signature.id);
                          await loadSignatures();
                        }}
                      >
                        {t("signature.makeDefault")}
                      </button>
                      <button
                        type="button"
                        className="inline-flex min-h-11 items-center justify-center rounded px-gutter-sm font-label text-label-sm text-light-error dark:text-dark-error"
                        onClick={() => setDeleteSignatureId(signature.id)}
                      >
                        {t("rules.delete")}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          {focusedScreen && mockScreen === "20" && <OutOfOfficeSettings mailboxId={mailboxId} />}

          <div id="settings-ruleEditor" className={`${activeSettingsSection === "rules" ? "flex" : "hidden"} min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest`}>
            <h3 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">
              {t("rules.createTitle")}
            </h3>
            {ruleError && (
              <div className="rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md text-body-sm text-light-on-error-container dark:border-dark-error/40 dark:bg-dark-error-container/40 dark:text-dark-error" role="alert">
                {ruleError}
              </div>
            )}
            <form className="flex min-w-0 flex-col gap-gutter-md" onSubmit={handleAddRule}>
              <div className="grid min-w-0 grid-cols-1 gap-gutter-md md:grid-cols-3">
                <div>
                  <label
                    className="mb-1 block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    {t("rules.ruleName")}
                  </label>
                  <input
                    type="text"
                    className="input-base"
                  placeholder={t("rules.namePlaceholder")}
                    value={newRuleName}
                    onChange={(e) => setNewRuleName(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label
                    className="mb-1 block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    {t("rules.conditionField")}
                  </label>
                <Select
                    className="input-base"
                    value={newRuleField}
                    onChange={(e) => setNewRuleField(e.target.value as any)}
                  >
                    <option value="subject">{t("rules.subject")}</option>
                    <option value="from">{t("rules.from")}</option>
                    <option value="to">{t("rules.toCc")}</option>
                    <option value="header">{t("rules.header")}</option>
                </Select>
                </div>

                <div>
                  <label
                    className="mb-1 block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    {t("rules.pattern")}
                  </label>
                  <input
                    type="text"
                    className="input-base"
                    placeholder={t("rules.patternPlaceholder")}
                    value={newRuleValue}
                    onChange={(e) => setNewRuleValue(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label
                    className="mb-1 block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    {t("rules.action")}
                  </label>
                  <Select
                    className="input-base"
                    value={newRuleAction}
                    onChange={(e) => setNewRuleAction(e.target.value as any)}
                  >
                    <option value="fileinto">{t("rules.fileIntoFolder")}</option>
                    <option value="addflag">{t("rules.markFlagged")}</option>
                    <option value="reject">{t("rules.reject")}</option>
                    <option value="discard">{t("rules.discard")}</option>
                  </Select>
                </div>
              </div>

              {newRuleAction === "fileinto" && (
                <div className="w-full max-w-xs">
                  <label
                    className="mb-1 block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    {t("rules.targetFolder")}
                  </label>
                  <select
                    className="input-base"
                    value={effectiveRuleTarget}
                    onChange={(e) => setNewRuleTarget(e.target.value)}
                  >
                    {folderOptions.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                  </select>
                </div>
              )}

              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center self-start rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary"
              >
                {editingRuleId ? t("rules.saveEdit") : t("rules.add")}
              </button>
            </form>
          </div>

          <div id="settings-flagAlerts" className={`${activeSettingsSection === "flagAlerts" ? "flex" : "hidden"} min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest`}>
            <h3 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">
              {t("settings.flagAlertTitle")}
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t("settings.flagAlertDescription")}
            </p>
            <div className="grid gap-gutter-md">
              {FLAG_COLORS.map((color) => (
                <div
                  key={color}
                  className="grid min-w-0 grid-cols-1 items-center gap-gutter-sm rounded-md border border-light-outline-variant p-gutter-md dark:border-dark-outline-variant sm:grid-cols-[140px_minmax(0,1fr)_minmax(0,1fr)]"
                >
                  <label
                    className="flex items-center gap-gutter-sm font-label text-label-md"
                  >
                    <input
                      type="checkbox"
                      checked={flagAlerts[color].enabled}
                      onChange={(e) =>
                        setFlagAlerts((prev) => ({
                          ...prev,
                          [color]: {
                            ...prev[color],
                            enabled: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span
                      className={`size-2.5 rounded-full ${FLAG_SWATCH_CLASSES[color]}`}
                    />
                    {t(`settings.flag.${color}` as "settings.flag.red" | "settings.flag.blue" | "settings.flag.green" | "settings.flag.orange" | "settings.flag.purple")}
                  </label>
                  <input
                    className="min-h-11 min-w-0 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm text-body-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"
                    value={flagAlerts[color].title}
                    placeholder={t("settings.alertTitle")}
                    onChange={(e) =>
                      setFlagAlerts((prev) => ({
                        ...prev,
                        [color]: { ...prev[color], title: e.target.value },
                      }))
                    }
                  />
                  <input
                    className="min-h-11 min-w-0 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm text-body-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"
                    value={flagAlerts[color].message}
                    placeholder={t("settings.alertMessage")}
                    onChange={(e) =>
                      setFlagAlerts((prev) => ({
                        ...prev,
                        [color]: { ...prev[color], message: e.target.value },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center self-start rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary"
              disabled={isSavingFlagAlerts || !mailboxId}
              onClick={() => void saveFlagAlerts()}
            >
              {isSavingFlagAlerts ? t("common.saving") : t("settings.saveFlagAlerts")}
            </button>
          </div>

          {/* Active Rules List */}
          <div id="settings-ruleList" className={`${activeSettingsSection === "rules" ? "" : "hidden"} min-w-0 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest`}>
            <h3 className="mb-gutter-md font-headline text-title-lg text-light-primary dark:text-dark-primary">
              {t("rules.activeRules")}
            </h3>
            <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-body-sm">
              <thead>
                <tr
                  style={{
                    background: "var(--surface-canvas)",
                    borderBottom: "1px solid var(--neutral-border)",
                    color: "var(--neutral-label)",
                    fontWeight: 500,
                  }}
                >
                  <th style={{ padding: "12px 16px" }}>{t("rules.status")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("rules.name")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("rules.condition")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("rules.action")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("rules.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr
                    key={r.id}
                    style={{ borderBottom: "1px solid var(--neutral-border)" }}
                  >
                    <td style={{ padding: "12px 16px" }}>
                      <input
                        type="checkbox"
                        aria-label={t("rules.toggle", { name: r.name })}
                        checked={r.active}
                        onChange={() => void toggleRuleActive(r)}
                        style={{
                          accentColor: "var(--iris-violet)",
                          width: "16px",
                          height: "16px",
                        }}
                      />
                    </td>
                    <td
                      style={{
                        padding: "12px 16px",
                        fontWeight: 500,
                        color: "var(--deep-navy)",
                      }}
                    >
                      {r.name}
                    </td>
                    <td
                      style={{
                        padding: "12px 16px",
                        color: "var(--neutral-body)",
                        fontFamily: "var(--font-mono)",
                        fontSize: "13px",
                      }}
                    >
                      {t(`rules.${r.field}` as "rules.from" | "rules.subject" | "rules.toCc" | "rules.header")} {t("rules.contains")} “{r.value}”
                    </td>
                    <td
                      style={{
                        padding: "12px 16px",
                        color: "var(--neutral-body)",
                      }}
                    >
                      {r.action === "fileinto" ? `${t("rules.fileIntoFolder")}: ${folderOptions.find(folder => folder.id === r.targetFolder)?.name ?? r.targetFolder}` : t(`rules.action.${r.action}` as "rules.action.reject" | "rules.action.discard" | "rules.action.addflag" | "rules.action.redirect" | "rules.action.fileinto")}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <button type="button" className="btn btn-secondary" onClick={() => editRule(r)}>{t("rules.edit")}</button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{
                          color: "var(--accent-ruby)",
                          padding: "4px 8px",
                          fontSize: "13px",
                        }}
                        onClick={() => setDeleteRuleId(r.id)}
                      >
                        {t("rules.delete")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
          <ConfirmDialog open={!!deleteRuleId} title={t("rules.deleteTitle")} message={t("rules.deleteConfirm")} tone="danger" onCancel={() => setDeleteRuleId(null)} onConfirm={() => { if (deleteRuleId) void deleteRule(deleteRuleId); setDeleteRuleId(null); }} />
          <ConfirmDialog open={!!deleteSignatureId} title={t("signature.deleteTitle")} message={t("signature.deleteConfirm")} tone="danger" onCancel={() => setDeleteSignatureId(null)} onConfirm={() => { if (deleteSignatureId) void webmailClient.deleteSignature(deleteSignatureId).then(loadSignatures); setDeleteSignatureId(null); }} />
          </section>
          </>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

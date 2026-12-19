import React, { useEffect, useRef, useState } from "react";
import type { MailSignature, SieveFilterRule } from "../types";
import { webmailClient } from "./WebmailApiClient";
import { SieveScriptSettings } from "./SieveScriptSettings";
import { MfaSecuritySettings } from "./MfaSecuritySettings";
import { DeviceSettings } from "./DeviceSettings";
import { useI18n } from "../i18n";
import { FolderSettings } from "./settings/FolderSettings";
import { OutOfOfficeSettings } from "./settings/OutOfOfficeSettings";
import { Checkbox, Chip, Select } from "./ui";
import { ChangePasswordView } from "./ChangePasswordView";
import { ConfirmDialog } from "./ui";
import { GeneralSettings } from "./settings/GeneralSettings";
import { SignatureSettings } from "./settings/SignatureSettings";
import { SettingsSignOut } from "./settings/SettingsSignOut";
import { useSecurityPreview } from "./settings/security/useSecurityPreview";
import type { Mailbox } from "../types";
import { settingsIcons } from "./ui/icons";
const SettingsChevron = settingsIcons.chevronRight;

const FLAG_COLORS = ["red", "blue", "green", "orange", "purple"] as const;
const FLAG_SWATCH_CLASSES: Record<FlagColor, string> = {
  red: "bg-light-flag-red dark:bg-dark-flag-red",
  blue: "bg-light-flag-blue dark:bg-dark-flag-blue",
  green: "bg-light-flag-green dark:bg-dark-flag-green",
  orange: "bg-light-flag-orange dark:bg-dark-flag-orange",
  purple: "bg-light-flag-purple dark:bg-dark-flag-purple",
};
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
  const onRulesChangedRef = useRef(onRulesChanged);
  useEffect(() => { onRulesChangedRef.current = onRulesChanged; }, [onRulesChanged]);
  const securityPreview = useSecurityPreview();
  const initialRule = securityPreview?.initialRule ?? (securityPreview?.activeSection === "rules" ? initialRules[0] : undefined);
  const settingsFixture = import.meta.env.DEV
    ? (window.history.state as { settingsFixture?: { screen?: string; signatureName?: string; signatureHtml?: string; subject?: string; message?: string; days?: number; enabled?: boolean } } | null)?.settingsFixture
    : undefined;
  const [activeSettingsSection, setActiveSettingsSection] = useState<string | null>(() => {
    const hashSection = window.location.hash.match(/^#settings-([\w-]+)$/)?.[1];
    if (hashSection) return hashSection;
    return securityPreview?.activeSection ?? (typeof window.matchMedia === "function" && window.matchMedia("(max-width: 767px)").matches ? null : "generalLanguage");
  });
  const [rules, setRules] = useState<SieveFilterRule[]>(initialRules);
  const [newRuleName, setNewRuleName] = useState(() => initialRule?.name ?? "");
  const [newRuleField, setNewRuleField] = useState<
    "from" | "subject" | "to" | "header"
  >(initialRule?.field ?? "subject");
  const [newRuleComparator, setNewRuleComparator] = useState<SieveFilterRule["comparator"]>(() => initialRule?.comparator ?? "contains");
  const [newRuleValue, setNewRuleValue] = useState(() => initialRule?.value ?? "");
  const [newRuleAction, setNewRuleAction] = useState<
    "fileinto" | "redirect" | "reject" | "addflag" | "discard"
  >(initialRule?.action ?? "fileinto");
  const [newRuleTarget, setNewRuleTarget] = useState(() => initialRule?.targetFolder ?? "");
  const [refreshInterval, setRefreshInterval] = useState(() => {
    const stored = window.localStorage.getItem(
      "miautrix_webmail_refresh_interval",
    );
    return stored ? (stored as any) : "5m";
  });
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
  const [signatureName, setSignatureName] = useState(settingsFixture?.signatureName ?? "");
  const [signatureContent, setSignatureContent] = useState(settingsFixture?.signatureHtml?.replace(/<br\s*\/?\s*>/gi, "\n").replace(/<[^>]+>/g, "") ?? "");
  const [signatureHtml, setSignatureHtml] = useState(settingsFixture?.signatureHtml ?? "");
  const [editingSignatureId, setEditingSignatureId] = useState<string | null>(
    null,
  );
  const [signatureDefault, setSignatureDefault] = useState(settingsFixture?.screen === "signatures-ooo");
  const [ruleError, setRuleError] = useState("");
  const [folderOptions, setFolderOptions] = useState<Mailbox[]>([]);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(() => initialRule?.id ?? null);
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
    if (mailboxId) void webmailClient.getSieveRules(mailboxId).then(result => { if (active) { setRules(result.data); onRulesChangedRef.current(result.data); } }).catch(() => undefined);
    return () => { active = false; };
  }, [mailboxId]);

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
        comparator: newRuleComparator,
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
    setNewRuleComparator(rule.comparator); setNewRuleValue(rule.value); setNewRuleAction(rule.action); setNewRuleTarget(rule.targetFolder ?? "");
  };
  const effectiveRuleTarget = newRuleTarget || folderOptions.find(folder => folder.role === "archive")?.id || folderOptions[0]?.id || "";
  const settingsSections = [
    ["generalLanguage", "settings"], ["folders", "folder"], ["security", "shieldCheck"],
    ["devices", "smartphone"], ["rules", "listFilter"], ["signatures", "penLine"], ["flagAlerts", "flag"],
  ] as const;

  
  return (
    <div className="settings-page min-h-full bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface" data-active-section={activeSettingsSection ?? ""}>
      
      <main className="min-w-0 bg-light-surface px-gutter-lg py-gutter-sm dark:bg-dark-surface md:bg-light-surface-container-lowest dark:md:bg-dark-surface-container-lowest md:px-0 md:py-0">
        <div className="flex w-full flex-col gap-gutter-md md:gap-gutter-xl">
          <header className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md dark:border-dark-outline-variant md:hidden"><h1 className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("settings.title")}</h1><span className="truncate font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{currentUserEmail}</span></header>
          <div className="grid min-w-0 gap-gutter-xl lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside className={`settings-section-list bg-transparent px-0 py-gutter-sm md:min-h-screen md:bg-light-surface-container-low md:px-gutter-sm md:py-gutter-md dark:md:bg-dark-surface-container-low ${activeSettingsSection ? "hidden md:block" : "block"}`} aria-label={t("settings.preferences")}>
              <span className="mb-gutter-sm block px-gutter-sm font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.preferences")}</span>
              <div className="mb-[20px] divide-y divide-light-outline-variant rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md dark:divide-dark-outline-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest md:hidden">
                <div className="flex min-h-11 items-center justify-between gap-gutter-sm"><label htmlFor="mobile-language" className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{t("language")}</label><Select id="mobile-language" className="max-w-40 border-0 bg-transparent px-0" value={language} onChange={(event) => setLanguage(event.target.value as "es" | "en")}><option value="es">{t("language.es")}</option><option value="en">{t("language.en")}</option></Select></div>
                <div className="flex min-h-11 items-center justify-between gap-gutter-sm"><span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{t("nav.theme")}</span><div className="flex items-center gap-1">{(["light", "dark"] as const).map((option, index) => <React.Fragment key={option}>{index > 0 && <span aria-hidden="true" className="text-light-on-surface-variant">/</span>}<button type="button" aria-pressed={theme === option} onClick={() => setTheme(option)} className={`min-h-9 px-gutter-sm font-label text-label-sm ${theme === option ? "text-light-primary dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}>{t(`theme.${option}` as "theme.light" | "theme.dark")}</button></React.Fragment>)}</div></div>
                <div className="flex min-h-11 items-center justify-between gap-gutter-sm"><span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{t("settings.pwaNotifications")}</span><Chip className="rounded-full bg-light-secondary-container px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">{t("settings.notificationsActive")}</Chip></div>
              </div>
              <span className="mb-gutter-sm block px-gutter-sm font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant md:hidden">{t("settings.accountSecurity")}</span>
              <nav className="flex flex-col gap-0 rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest md:mt-gutter-sm md:gap-gutter-xs md:border-0 md:bg-transparent dark:md:bg-transparent" aria-label={t("settings.preferences")}>
                {settingsSections.map(([key, icon]) => { const Icon = settingsIcons[icon as keyof typeof settingsIcons]; return <a key={key} href={`#settings-${key}`} aria-current={activeSettingsSection === key ? "page" : undefined} onClick={() => setActiveSettingsSection(key)} className={`${["generalLanguage", "folders", "flagAlerts"].includes(key) ? "hidden md:flex" : "flex"} min-h-11 items-center gap-gutter-sm border-b border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md last:border-b-0 hover:bg-light-surface-container dark:border-dark-outline-variant dark:hover:bg-dark-surface-container md:min-h-9 md:py-0 md:rounded md:border-0 ${activeSettingsSection === key ? "bg-light-surface-container-high text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}><Icon className="size-5 shrink-0" aria-hidden="true" /><span>{t(key === "security" ? "settings.mobileSecurity" : key === "devices" ? "settings.mobileDevices" : key === "rules" ? "settings.mobileRules" : `settings.${key}` as "settings.generalLanguage" | "settings.folders" | "settings.security" | "settings.devices" | "settings.rules" | "settings.signatures" | "settings.flagAlerts")}</span><SettingsChevron className="ml-auto size-4 md:hidden" aria-hidden="true" /></a>; })}
              </nav>
              <SettingsSignOut onSignOut={() => void webmailClient.logout().finally(() => window.location.reload())} />
              
            </aside>
            <div className={`settings-section-content min-w-0 flex-col gap-gutter-xl lg:max-w-[896px] md:pt-gutter-xl ${activeSettingsSection ? "flex" : "hidden md:flex"}`}>
          <>
          <button type="button" className="settings-back inline-flex min-h-11 items-center gap-gutter-sm self-start rounded border border-light-outline-variant px-gutter-md font-label text-label-md dark:border-dark-outline-variant md:hidden" onClick={() => setActiveSettingsSection(null)}>{t("settings.backToSections")}</button>
          <section id="settings-security" className={activeSettingsSection === "security" ? "" : "hidden"} aria-label={t("settings.security")}>
            {securityPreview?.mfaSetup && <header className="mb-gutter-xl flex items-center gap-gutter-sm"><h1 className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("mfa.headerTitle")}</h1></header>}
            {securityPreview?.showPasswordSessions && <header className="mb-gutter-xl"><h1 className="font-headline text-headline-md text-light-primary dark:text-dark-primary">{t("password.sessionsTitle")}</h1><p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("password.sessionsDescription")}</p></header>}
            {!securityPreview?.mfaSetup && <ChangePasswordView required={false} showDescription={!securityPreview?.showPasswordSessions} previewStrong={securityPreview?.showPasswordSessions} onChanged={async () => undefined} />}
            {!securityPreview?.showPasswordSessions && <MfaSecuritySettings initialSetup={securityPreview?.mfaSetup} initialRecoveryCodes={securityPreview?.recoveryCodes} />}
            {securityPreview?.showPasswordSessions && <section aria-labelledby="sessions-card-title" className="mt-gutter-xl flex min-h-[250px] flex-col rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"><div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant bg-light-surface-container-low px-gutter-xl py-[18px] dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><h2 id="sessions-card-title" className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("password.sessionsHeading")}</h2><button type="button" disabled className="min-h-9 rounded border border-light-error px-gutter-md font-label text-label-md text-light-error opacity-50">{t("password.sessionsCloseAllDisabled")}</button></div><div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">{[0, 1, 2].map(index => { const Icon = index === 0 ? settingsIcons.monitor : index === 2 ? settingsIcons.mail : settingsIcons.smartphone; return <div key={index} className={`flex min-h-[68px] items-center justify-between gap-gutter-md px-gutter-xl py-gutter-md ${index === 1 ? "bg-light-surface-container-low/50 dark:bg-dark-surface-container-low/50" : ""}`}><div className="flex items-center gap-gutter-md"><Icon className="size-5 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" /><div className="flex flex-col gap-gutter-xs"><span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("password.sessionRowUnavailable")}</span><span className="font-mono text-mono-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("password.sessionsUnavailable")}</span></div></div>{index === 0 ? <span className="rounded-full bg-light-surface-container-high px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant">{t("password.sessionUnavailableBadge")}</span> : <button type="button" disabled className="min-h-8 rounded border border-light-outline-variant px-gutter-sm font-label text-label-sm text-light-error opacity-50 dark:border-dark-outline-variant">{t("password.sessionActionUnavailable")}</button>}</div>; })}</div><p className="sr-only">{t("password.sessionsUnavailable")}</p></section>}
          </section>
          <div id="settings-folders" className={activeSettingsSection === "folders" ? "" : "hidden"}><FolderSettings mailboxId={mailboxId} initialDeleteFolderId={settingsFixture?.screen === "folders" ? "p-facturas" : undefined} initialEditingFolderId={settingsFixture?.screen === "folders" ? "p-proyectos" : undefined} /></div>
          <section id="settings-rules" className={["rules", "devices", "generalLanguage", "signatures", "flagAlerts"].includes(activeSettingsSection ?? "") ? "" : "hidden"} aria-label={t("settings.rules")}>
          <header id="settings-ruleHeading" className="hidden">
            <h2 className="font-headline text-headline-md text-light-primary dark:text-dark-primary">{t("rules.pageTitle")}</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("rules.pageDescription")}</p>
          </header>
          <details className="hidden" id="settings-sieveScripts">
            <summary>{t("settings.advancedScripts")}</summary>
            <SieveScriptSettings mailboxId={mailboxId} />
          </details>
          <div className={activeSettingsSection === "rules" ? "block" : "hidden"}>
<div className="flex max-w-[896px] flex-col gap-gutter-xl">
            <section className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-md"><div><h1 className="font-headline text-headline-md text-light-primary dark:text-dark-primary">{t("rules.pageTitle")}</h1><p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("rules.orderDescription")}</p></div><div className="flex items-center gap-gutter-sm"><details className="relative"><summary className="flex min-h-10 cursor-pointer list-none items-center rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md font-label text-label-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">{t("rules.sieveScripts")}</summary><div className="absolute right-0 z-10 mt-gutter-xs w-96 max-w-[80vw] rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md shadow-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"><SieveScriptSettings mailboxId={mailboxId} /></div></details><button type="button" className="min-h-10 rounded bg-light-secondary px-gutter-md font-label text-label-md text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" onClick={() => { setEditingRuleId(null); setNewRuleName(""); setNewRuleField("subject"); setNewRuleComparator("contains"); setNewRuleValue(""); setNewRuleAction("fileinto"); setNewRuleTarget(""); }}>{t("rules.newRule")}</button></div></div>
              <div className="divide-y divide-light-outline-variant rounded-md border border-light-outline-variant bg-light-surface-container-low dark:divide-dark-outline-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low">
                {rules.map((rule, index) => <div key={rule.id} className={`flex flex-wrap items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm ${index === 0 && rule.active ? "bg-light-surface-container-highest/50 dark:bg-dark-surface-container-highest/50" : ""}`}><div className="flex min-w-0 items-center gap-gutter-sm"><div className="flex flex-col"><button type="button" aria-label={t("rules.moveUp")} disabled className="h-5 w-6 cursor-not-allowed text-light-on-surface-variant opacity-40">↑</button><button type="button" aria-label={t("rules.moveDown")} disabled className="h-5 w-6 cursor-not-allowed text-light-on-surface-variant opacity-40">↓</button></div><Checkbox aria-label={t("rules.toggle", { name: rule.name })} checked={rule.active} onChange={() => void toggleRuleActive(rule)} className="size-4 accent-light-secondary" /><div className="flex min-w-0 flex-col"><span className={`font-body text-title-sm ${rule.active ? "text-light-primary dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}>{index + 1}. {rule.name}{!rule.active ? ` (${t("rules.inactive")})` : ""}</span><span className="break-all font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t(`rules.${rule.field}` as "rules.from" | "rules.subject" | "rules.toCc" | "rules.header")} {t(`rules.${rule.comparator}` as "rules.contains" | "rules.is" | "rules.matches" | "rules.exists")} “{rule.value}” → {rule.action === "fileinto" ? `${t("rules.fileIntoFolder")} ${folderOptions.find(folder => folder.id === rule.targetFolder)?.name ?? rule.targetFolder}` : t(`rules.action.${rule.action}` as "rules.action.reject" | "rules.action.discard" | "rules.action.addflag" | "rules.action.redirect" | "rules.action.fileinto")}</span></div></div><div className="flex items-center gap-gutter-xs"><button type="button" className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm font-label text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" onClick={() => editRule(rule)}>{t("rules.edit")}</button><button type="button" className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm font-label text-label-sm text-light-error dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-error" onClick={() => setDeleteRuleId(rule.id)}>{t("rules.delete")}</button></div></div>)}
              </div>
            </section>
            <section className="flex flex-col gap-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-low">
              <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md dark:border-dark-outline-variant"><h2 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{editingRuleId ? `${t("rules.edit")}: ${newRuleName}` : t("rules.createTitle")}</h2>{editingRuleId && <span className="rounded-full bg-light-secondary-container px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">{t("rules.active")}</span>}</div>
              {ruleError && <div role="alert" className="rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md text-light-on-error-container dark:border-dark-error/40 dark:bg-dark-error-container/40 dark:text-dark-error">{ruleError}</div>}
              <form className="flex flex-col gap-gutter-lg" onSubmit={handleAddRule}>
                <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("rules.ruleName")}<input className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md font-body text-body-md text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" value={newRuleName} onChange={event => setNewRuleName(event.target.value)} required /></label>
                <div className="flex flex-col gap-gutter-sm"><span className="font-label text-label-md text-light-primary dark:text-dark-primary">{t("rules.conditionsAll")}</span><div className="grid min-w-0 grid-cols-1 items-center gap-gutter-sm sm:grid-cols-[1fr_1fr_1.5fr_auto]"><Select aria-label={t("rules.conditionField")} className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={newRuleField} onChange={event => setNewRuleField(event.target.value as typeof newRuleField)}><option value="subject">{t("rules.subject")}</option><option value="from">{t("rules.from")}</option><option value="to">{t("rules.toCc")}</option><option value="header">{t("rules.header")}</option></Select><Select aria-label={t("rules.comparator")} className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={newRuleComparator} onChange={event => setNewRuleComparator(event.target.value as SieveFilterRule["comparator"])}><option value="contains">{t("rules.contains")}</option><option value="is">{t("rules.is")}</option><option value="matches">{t("rules.matches")}</option><option value="exists">{t("rules.exists")}</option></Select><input aria-label={t("rules.pattern")} className="min-h-11 min-w-0 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm font-body text-body-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={newRuleValue} onChange={event => setNewRuleValue(event.target.value)} required /><button type="button" aria-label={t("rules.removeCondition")} disabled className="size-8 text-light-on-surface-variant opacity-40">×</button></div></div>
                <div className="flex flex-col gap-gutter-sm"><span className="font-label text-label-md text-light-primary dark:text-dark-primary">{t("rules.actionsRun")}</span><div className="grid min-w-0 grid-cols-1 items-center gap-gutter-sm sm:grid-cols-[1fr_1.5fr_auto]"><Select aria-label={t("rules.action")} className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={newRuleAction} onChange={event => setNewRuleAction(event.target.value as typeof newRuleAction)}><option value="fileinto">{t("rules.fileIntoFolder")}</option><option value="addflag">{t("rules.markFlagged")}</option><option value="reject">{t("rules.reject")}</option><option value="discard">{t("rules.discard")}</option></Select>{newRuleAction === "fileinto" ? <Select aria-label={t("rules.targetFolder")} className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={effectiveRuleTarget} onChange={event => setNewRuleTarget(event.target.value)}>{folderOptions.map(folder => <option key={folder.id} value={folder.id}>{folder.name} ({folder.role === "custom" ? t("rules.personalFolder") : folder.name})</option>)}</Select> : <span />}<button type="button" aria-label={t("rules.removeAction")} disabled className="size-8 text-light-on-surface-variant opacity-40">×</button></div></div>
                <div className="flex justify-end gap-gutter-sm border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant"><button type="button" className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg font-label text-label-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" onClick={() => { setEditingRuleId(null); setNewRuleName(""); setNewRuleValue(""); }}>{t("common.cancel")}</button><button type="submit" className="min-h-11 rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary">{t("rules.saveEdit")}</button></div>
              </form>
            </section>
          </div>

          </div>

          <section id="settings-generalLanguage" className={`${activeSettingsSection === "generalLanguage" ? "block" : "hidden"} min-w-0`} aria-label={t("settings.generalLanguage")}>
            <GeneralSettings language={language} setLanguage={setLanguage} theme={theme} setTheme={setTheme} refreshInterval={refreshInterval} setRefreshInterval={handleRefreshIntervalChange} rule={rules[0]} openSection={setActiveSettingsSection} />
          </section>

          <section id="settings-devices" className={activeSettingsSection === "devices" ? "" : "hidden"} aria-label={t("settings.devices")}>
            <DeviceSettings username={currentUserEmail} initialToken={securityPreview?.deviceToken} initialDeviceName={securityPreview?.deviceName} />
          </section>
          <div id="settings-signatures" className={`${activeSettingsSection === "signatures" ? "flex" : "hidden"} min-w-0 flex-col gap-gutter-md`}>
            <SignatureSettings signatures={signatures} name={signatureName} content={signatureContent} html={signatureHtml} isDefault={signatureDefault} editingId={editingSignatureId} onName={setSignatureName} onContent={setSignatureContent} onHtml={setSignatureHtml} onDefault={setSignatureDefault} onSave={(event) => void handleSaveSignature(event)} onNew={resetSignatureForm} onEdit={handleEditSignature} onDelete={setDeleteSignatureId} />

          </div>
          {activeSettingsSection === "signatures" && <OutOfOfficeSettings mailboxId={mailboxId} initialFixture={settingsFixture?.screen === "signatures-ooo" ? settingsFixture : undefined} />}

          <div id="settings-ruleEditor-legacy" className="hidden">
            <h3 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">
              {t("rules.createTitle")}
            </h3>
            {ruleError && (
              <div className="rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md text-body-sm text-light-on-error-container dark:border-dark-error/40 dark:bg-dark-error-container/40 dark:text-dark-error" role="alert">
                {ruleError}
              </div>
            )}
            <form className="flex min-w-0 flex-col gap-gutter-md" onSubmit={handleAddRule}>
              <div className="grid min-w-0 grid-cols-1 gap-gutter-md md:grid-cols-4">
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
                  <label className="mb-1 block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{t("rules.comparator")}</label>
                  <Select aria-label={t("rules.comparator")} className="input-base" value={newRuleComparator} onChange={(e) => setNewRuleComparator(e.target.value as SieveFilterRule["comparator"])}>
                    <option value="contains">{t("rules.contains")}</option>
                    <option value="is">{t("rules.is")}</option>
                    <option value="matches">{t("rules.matches")}</option>
                    <option value="exists">{t("rules.exists")}</option>
                  </Select>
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
          <div id="settings-ruleList-legacy" className="hidden">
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




import React, { useEffect, useState } from "react";
import type { MailSignature, SieveFilterRule } from "../types";
import { webmailClient } from "./WebmailApiClient";
import { readWorkHours, writeWorkHours } from "./workHours";
import { SieveScriptSettings } from "./SieveScriptSettings";
import { MfaSecuritySettings } from "./MfaSecuritySettings";
import { DeviceSettings } from "./DeviceSettings";
import { useI18n } from "../i18n";
import { FolderSettings } from "./settings/FolderSettings";
import { sanitizeSignatureHtml } from "./settings/signaturePreview";
import { ChangePasswordView } from "./ChangePasswordView";
import { ConfirmDialog } from "./ui";
import type { Mailbox } from "../types";
import { Flag, Folder, ListFilter, PenLine, Settings2, ShieldCheck, Smartphone } from "lucide-react";

const FLAG_COLORS = ["red", "blue", "green", "orange", "purple"] as const;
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
  const [signatureName, setSignatureName] = useState("");
  const [signatureContent, setSignatureContent] = useState("");
  const [signatureHtml, setSignatureHtml] = useState("");
  const [editingSignatureId, setEditingSignatureId] = useState<string | null>(
    null,
  );
  const [signatureDefault, setSignatureDefault] = useState(false);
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

  return (
    <div className="min-h-full bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
      <main className="min-w-0 bg-light-surface-container-lowest px-gutter-lg py-gutter-xl dark:bg-dark-surface-container-lowest md:px-gutter-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-gutter-xl">
          <header className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-primary dark:text-dark-primary">{t("settings.title")}</h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.description")}</p>
          </header>
          <div className="grid min-w-0 gap-gutter-xl lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low" aria-label={t("settings.preferences")}>
              <span className="px-gutter-sm font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.preferences")}</span>
              <nav className="mt-gutter-sm flex flex-col gap-gutter-xs" aria-label={t("settings.preferences")}>
                {settingsSections.map(([key, Icon]) => <a key={key} href={`#settings-${key}`} className="flex min-h-11 items-center gap-gutter-sm rounded px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"><Icon className="size-5 shrink-0" aria-hidden="true" /><span>{t(`settings.${key}` as "settings.generalLanguage" | "settings.folders" | "settings.security" | "settings.devices" | "settings.rules" | "settings.signatures" | "settings.flagAlerts")}</span></a>)}
              </nav>
            </aside>
            <div className="flex min-w-0 flex-col gap-gutter-xl">
          <section id="settings-security" aria-label={t("settings.security")}>
            <ChangePasswordView required={false} onChanged={async () => undefined} />
            <MfaSecuritySettings />
          </section>
          <section id="settings-devices" aria-label={t("settings.devices")}>
            <DeviceSettings username={currentUserEmail} />
          </section>
          <div id="settings-folders"><FolderSettings mailboxId={mailboxId} /></div>
          <section id="settings-rules" aria-label={t("settings.rules")}>
          <details className="card">
            <summary>{t("settings.advancedScripts")}</summary>
            <SieveScriptSettings mailboxId={mailboxId} />
          </details>

          <section
            className="card"
            id="settings-generalLanguage"
            aria-labelledby="preferences-heading"
            style={{ marginBottom: "32px" }}
          >
            <h3
              id="preferences-heading"
              style={{ fontSize: "1.25rem", marginBottom: "16px" }}
            >
              {t("settings.preferences")}
            </h3>
            <label
              style={{
                display: "grid",
                gap: "6px",
                maxWidth: "280px",
                marginBottom: "12px",
              }}
            >
              {t("language")}
              <select
                className="input-base"
                aria-label={t("language")}
                value={language}
                onChange={(event) =>
                  setLanguage(event.target.value as "es" | "en")
                }
              >
                <option value="es">{t("language.es")}</option>
                <option value="en">{t("language.en")}</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: "6px", maxWidth: "280px" }}>
              {t("nav.theme")}
              <select
                className="input-base"
                aria-label={t("nav.theme")}
                value={theme}
                onChange={(event) =>
                  setTheme(event.target.value as "system" | "light" | "dark")
                }
              >
                <option value="system">{t("theme.system")}</option>
                <option value="light">{t("theme.light")}</option>
                <option value="dark">{t("theme.dark")}</option>
              </select>
            </label>
          </section>

          <div id="settings-signatures" className="card" style={{ marginBottom: "32px" }}>
            <h3 style={{ fontSize: "1.25rem", marginBottom: "16px" }}>
              {t("settings.generalSettings")}
            </h3>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ flex: "0 0 200px" }}>
                <label
                  style={{
                    fontSize: "13px",
                    fontWeight: 500,
                    color: "var(--deep-navy)",
                  }}
                >
                  {t("settings.refreshInterval")}
                </label>
              </div>
              <select
                className="input-base"
                style={{ width: "200px" }}
                value={refreshInterval}
                onChange={(e) => handleRefreshIntervalChange(e.target.value)}
              >
                <option value="off">{t("settings.off")}</option>
                <option value="1m">{t("settings.oneMinute")}</option>
                <option value="5m">{t("settings.fiveMinutes")}</option>
                <option value="15m">{t("settings.fifteenMinutes")}</option>
                <option value="30m">{t("settings.thirtyMinutes")}</option>
              </select>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                marginTop: "16px",
              }}
            >
              <div style={{ flex: "0 0 200px" }}>
                <label
                  style={{
                    fontSize: "13px",
                    fontWeight: 500,
                    color: "var(--deep-navy)",
                  }}
                >
                  {t("settings.workingHours")}
                </label>
              </div>
              <div
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
              >
                <input
                  className="input-base"
                  type="time"
                  aria-label={t("settings.workStart")}
                  style={{ width: "130px" }}
                  value={workHours.startLabel}
                  onChange={(e) =>
                    handleWorkHoursChange(e.target.value, workHours.endLabel)
                  }
                />
                <span
                  style={{ color: "var(--neutral-label)", fontSize: "13px" }}
                >
                  {t("settings.to")}
                </span>
                <input
                  className="input-base"
                  type="time"
                  aria-label={t("settings.workEnd")}
                  style={{ width: "130px" }}
                  value={workHours.endLabel}
                  onChange={(e) =>
                    handleWorkHoursChange(workHours.startLabel, e.target.value)
                  }
                />
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                marginTop: "16px",
              }}
            >
              <div style={{ flex: "0 0 200px" }}>
                <label
                  style={{
                    fontSize: "13px",
                    fontWeight: 500,
                    color: "var(--deep-navy)",
                  }}
                >
                  {t("settings.workDays")}
                </label>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                {WORK_DAY_OPTIONS.map((day) => (
                  <label
                    key={day}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      fontSize: "13px",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={workHours.workDays.includes(day)}
                      onChange={() => handleWorkDayToggle(day)}
                      style={{ accentColor: "var(--iris-violet)" }}
                    />
                  {t(`settings.day${day}` as "settings.day0" | "settings.day1" | "settings.day2" | "settings.day3" | "settings.day4" | "settings.day5" | "settings.day6")}
                  </label>
                ))}
              </div>
            </div>
            <p
              style={{
                fontSize: "12px",
                color: "var(--neutral-label)",
                margin: "8px 0 0 0",
              }}
            >
              {t("settings.workHoursHint")}
            </p>
          </div>
          <div className="card" style={{ marginBottom: "32px" }}>
            <h3 style={{ fontSize: "1.25rem", marginBottom: "16px" }}>
              {t("settings.signatures")}
            </h3>
            <form
              onSubmit={handleSaveSignature}
              style={{ display: "grid", gap: "12px", marginBottom: "16px" }}
            >
              <input
                className="input-base"
                placeholder={t("signature.name")}
                value={signatureName}
                onChange={(e) => setSignatureName(e.target.value)}
              />
              <textarea
                className="input-base"
                placeholder={t("signature.plainText")}
                rows={3}
                value={signatureContent}
                onChange={(e) => setSignatureContent(e.target.value)}
              />
              <textarea
                className="input-base"
                placeholder={t("signature.html")}
                rows={5}
                value={signatureHtml}
                onChange={(e) => setSignatureHtml(e.target.value)}
              />
              <label
                style={{
                  display: "flex",
                  gap: "8px",
                  alignItems: "center",
                  fontSize: "13px",
                }}
              >
                <input
                  type="checkbox"
                  checked={signatureDefault}
                  onChange={(e) => setSignatureDefault(e.target.checked)}
                />
                {t("signature.setDefault")}
              </label>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: "8px 16px" }}
                >
                  {editingSignatureId ? t("signature.update") : t("signature.create")}
                </button>
                {editingSignatureId && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "8px 16px" }}
                    onClick={resetSignatureForm}
                  >
                    {t("common.cancel")}
                  </button>
                )}
              </div>
            </form>
            <div style={{ display: "grid", gap: "10px" }}>
              {signatures.length === 0 ? (
                <div style={{ color: "var(--neutral-body)", fontSize: "13px" }}>
                  {t("signature.empty")}
                </div>
              ) : (
                signatures.map((signature) => (
                  <div
                    key={signature.id}
                    style={{
                      border: "1px solid var(--neutral-border)",
                      borderRadius: "var(--radius-sm)",
                      padding: "12px",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {signature.name}{" "}
                        {signature.isDefault && (
                          <span className="security-badge">{t("signature.default")}</span>
                        )}
                      </div>
                      <div
                        style={{
                          whiteSpace: "pre-wrap",
                          color: "var(--neutral-body)",
                          fontSize: "13px",
                          marginTop: "6px",
                        }}
                      >
                        {signature.contentText}
                      </div>
                      {signature.contentHtml && (
                        <div
                          style={{
                            marginTop: "6px",
                            color: "var(--neutral-body)",
                            fontSize: "13px",
                          }}
                          dangerouslySetInnerHTML={{
                            __html: sanitizeSignatureHtml(signature.contentHtml),
                          }}
                        />
                      )}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: "6px",
                        alignItems: "flex-start",
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: "4px 8px", fontSize: "12px" }}
                        onClick={() => handleEditSignature(signature)}
                      >
                        {t("rules.edit")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: "4px 8px", fontSize: "12px" }}
                        onClick={async () => {
                          await webmailClient.setDefaultSignature(signature.id);
                          await loadSignatures();
                        }}
                      >
                        {t("signature.makeDefault")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{
                          padding: "4px 8px",
                          fontSize: "12px",
                          color: "var(--accent-ruby)",
                        }}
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

          <div id="settings-flagAlerts" className="card" style={{ marginBottom: "32px" }}>
            <h3 style={{ fontSize: "1.25rem", marginBottom: "16px" }}>
              {t("rules.createTitle")}
            </h3>
            {ruleError && (
              <div
                style={{
                  color: "var(--danger-red)",
                  fontSize: "13px",
                  marginBottom: "12px",
                }}
              >
                {ruleError}
              </div>
            )}
            <form onSubmit={handleAddRule}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "16px",
                  marginBottom: "16px",
                }}
              >
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--deep-navy)",
                      marginBottom: "4px",
                    }}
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
                  <div
                    style={{
                      fontSize: "12px",
                      color: "var(--neutral-body)",
                      marginTop: "6px",
                    }}
                  >
                    Move Jira Notifications
                  </div>
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--deep-navy)",
                      marginBottom: "4px",
                    }}
                  >
                    {t("rules.conditionField")}
                  </label>
                  <select
                    className="input-base"
                    value={newRuleField}
                    onChange={(e) => setNewRuleField(e.target.value as any)}
                  >
                    <option value="subject">{t("rules.subject")}</option>
                    <option value="from">{t("rules.from")}</option>
                    <option value="to">{t("rules.toCc")}</option>
                    <option value="header">{t("rules.header")}</option>
                  </select>
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--deep-navy)",
                      marginBottom: "4px",
                    }}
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
                    style={{
                      display: "block",
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--deep-navy)",
                      marginBottom: "4px",
                    }}
                  >
                    Action
                  </label>
                  <select
                    className="input-base"
                    value={newRuleAction}
                    onChange={(e) => setNewRuleAction(e.target.value as any)}
                  >
                    <option value="fileinto">{t("rules.fileIntoFolder")}</option>
                    <option value="addflag">{t("rules.markFlagged")}</option>
                    <option value="reject">{t("rules.reject")}</option>
                    <option value="discard">{t("rules.discard")}</option>
                  </select>
                </div>
              </div>

              {newRuleAction === "fileinto" && (
                <div style={{ marginBottom: "16px", maxWidth: "300px" }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--deep-navy)",
                      marginBottom: "4px",
                    }}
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
                className="btn btn-primary"
                style={{ padding: "8px 16px" }}
              >
                {editingRuleId ? t("rules.saveEdit") : t("rules.add")}
              </button>
            </form>
          </div>

          <div className="card" style={{ marginBottom: "32px" }}>
            <h3 style={{ fontSize: "1.25rem", marginBottom: "8px" }}>
              {t("settings.flagAlertTitle")}
            </h3>
            <p style={{ color: "var(--neutral-body)", marginTop: 0 }}>
              {t("settings.flagAlertDescription")}
            </p>
            <div style={{ display: "grid", gap: "16px" }}>
              {FLAG_COLORS.map((color) => (
                <div
                  key={color}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "140px 1fr 1fr",
                    gap: "12px",
                    alignItems: "center",
                    padding: "12px",
                    border: "1px solid var(--neutral-border)",
                    borderRadius: "var(--radius-sm)",
                  }}
                >
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontWeight: 600,
                    }}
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
                      style={{
                        width: "10px",
                        height: "10px",
                        borderRadius: "50%",
                        backgroundColor: `var(--flag-${color})`,
                      }}
                    />
                    {t(`settings.flag.${color}` as "settings.flag.red" | "settings.flag.blue" | "settings.flag.green" | "settings.flag.orange" | "settings.flag.purple")}
                  </label>
                  <input
                    className="input-base"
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
                    className="input-base"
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
              className="btn btn-primary"
              style={{ padding: "8px 16px", marginTop: "16px" }}
              disabled={isSavingFlagAlerts || !mailboxId}
              onClick={() => void saveFlagAlerts()}
            >
              {isSavingFlagAlerts ? t("common.saving") : t("settings.saveFlagAlerts")}
            </button>
          </div>

          {/* Active Rules List */}
          <div className="card">
            <h3 style={{ fontSize: "1.25rem", marginBottom: "16px" }}>
              {t("rules.activeRules")}
            </h3>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
                fontSize: "14px",
              }}
            >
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
          <ConfirmDialog open={!!deleteRuleId} title={t("rules.deleteTitle")} message={t("rules.deleteConfirm")} tone="danger" onCancel={() => setDeleteRuleId(null)} onConfirm={() => { if (deleteRuleId) void deleteRule(deleteRuleId); setDeleteRuleId(null); }} />
          <ConfirmDialog open={!!deleteSignatureId} title={t("signature.deleteTitle")} message={t("signature.deleteConfirm")} tone="danger" onCancel={() => setDeleteSignatureId(null)} onConfirm={() => { if (deleteSignatureId) void webmailClient.deleteSignature(deleteSignatureId).then(loadSignatures); setDeleteSignatureId(null); }} />
          </section>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

import { useEffect, useState } from "react";
import { useI18n } from "../../i18n";
import { webmailClient } from "../WebmailApiClient";
import { Switch } from "../ui";
import { vacationScript } from "../vacationScript";

type Script = { id: string; name: string; content: string; isActive?: boolean; is_active?: boolean };
type PreviewFixture = { subject?: string; message?: string; days?: number };

function readPreviewFixture(): PreviewFixture {
  try { return JSON.parse(window.localStorage.getItem("miautrix_webmail_settings_fixture") ?? "{}"); }
  catch { return {}; }
}

export function OutOfOfficeSettings({ mailboxId }: { mailboxId: string }) {
  const { t } = useI18n();
  const [scripts, setScripts] = useState<Script[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [subject, setSubject] = useState(() => readPreviewFixture().subject ?? "");
  const [message, setMessage] = useState(() => readPreviewFixture().message ?? "");
  const [days, setDays] = useState(() => readPreviewFixture().days ?? 7);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void webmailClient.getSieveScripts(mailboxId).then((items) => {
      if (!active) return;
      setScripts(items);
      const vacation = items.find((item) => item.name === t("advanced.outOfOffice"));
      setEnabled(Boolean(vacation && (vacation.isActive ?? vacation.is_active)));
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : t("advanced.loadError")); });
    return () => { active = false; };
  }, [mailboxId, t]);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const name = t("advanced.outOfOffice");
      const existing = scripts.find((item) => item.name === name);
      const saved = await webmailClient.saveSieveScript(mailboxId, name, vacationScript(subject, message, days), existing?.id);
      await webmailClient.setSieveScriptActive(mailboxId, saved.id, enabled);
      setScripts(await webmailClient.getSieveScripts(mailboxId));
    } catch (e) { setError(e instanceof Error ? e.message : t("advanced.saveError")); }
    finally { setSaving(false); }
  };

  return <section className="flex min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" aria-labelledby="settings-ooo-title">
    <div className="flex items-start justify-between gap-gutter-md">
      <div><h2 id="settings-ooo-title" className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("advanced.outOfOffice")}</h2><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.oooDescription")}</p></div>
      <Switch checked={enabled} onChange={setEnabled} label={t("advanced.enabled")} />
    </div>
    <div className="grid gap-gutter-md sm:grid-cols-3">
      <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.oooFrom")}<input className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md font-mono text-mono-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-low" type="text" value="24 dic 2026" disabled /></label>
      <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.oooUntil")}<input className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md font-mono text-mono-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-low" type="text" value="04 ene 2027" disabled /></label>
      <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("advanced.subject")}<input className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
      <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("advanced.daysBetweenReplies")}<input className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" type="number" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} /></label>
    </div>
    <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("advanced.message")}<textarea className="min-h-32 rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={message} onChange={(e) => setMessage(e.target.value)} /></label>
    {error && <p role="alert" className="text-body-sm text-light-error dark:text-dark-error">{error}</p>}
    <button type="button" className="inline-flex min-h-11 items-center justify-center self-start rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary" disabled={saving} onClick={() => void save()}>{saving ? t("common.saving") : t("settings.saveOutOfOffice")}</button>
  </section>;
}

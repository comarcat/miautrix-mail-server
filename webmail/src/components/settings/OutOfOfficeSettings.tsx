import { useEffect, useState } from "react";
import { useI18n } from "../../i18n";
import { webmailClient } from "../WebmailApiClient";
import { Switch } from "../ui";
import { vacationScript } from "../vacationScript";

type Script = { id: string; name: string; content: string; isActive?: boolean; is_active?: boolean };
type InitialFixture = { subject?: string; message?: string; days?: number; enabled?: boolean };

export function OutOfOfficeSettings({ mailboxId, initialFixture }: { mailboxId: string; initialFixture?: InitialFixture }) {
  const { t } = useI18n();
  const [scripts, setScripts] = useState<Script[]>([]);
  const [enabled, setEnabled] = useState(initialFixture?.enabled ?? false);
  const [subject, setSubject] = useState(initialFixture?.subject ?? "");
  const [message, setMessage] = useState(initialFixture?.message ?? "");
  const [days, setDays] = useState(initialFixture?.days ?? 7);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void webmailClient.getSieveScripts(mailboxId).then((items) => {
      if (!active) return;
      setScripts(items);
      const vacation = items.find((item) => item.name === t("advanced.outOfOffice"));
      if (vacation) setEnabled(Boolean(vacation.isActive ?? vacation.is_active));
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

  return <section className="mt-gutter-lg pt-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-md" aria-labelledby="settings-ooo-title">
    <div className="flex items-start justify-between gap-gutter-md">
      <div><h2 id="settings-ooo-title" className="font-headline text-title-lg text-light-primary dark:text-dark-on-surface">{t("advanced.outOfOffice")}</h2><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.oooDescription")}</p></div>
      <Switch checked={enabled} onChange={setEnabled} label={t("advanced.enabled")} />
    </div>
    <div className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-lg flex flex-col gap-gutter-md">
    <div className="grid grid-cols-1 gap-gutter-md desk:grid-cols-3">
      <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.oooFrom")}<input className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-xs font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums" type="text" value={t("settings.oooFromDate")} disabled /></label>
      <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.oooUntil")}<input className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-xs font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums" type="text" value={t("settings.oooUntilDate")} disabled /></label>
      <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.oooDaysBetween")}<input className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-xs font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums" type="number" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} /></label>
    </div>
      <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("advanced.subject")}<input className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-xs font-body text-body-md text-light-on-surface dark:text-dark-on-surface" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
      <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("advanced.message")}<textarea rows={3} className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface" value={message} onChange={(e) => setMessage(e.target.value)} /></label>
    {error && <p role="alert" className="text-body-sm text-light-error dark:text-dark-error">{error}</p>}
    <div className="flex justify-end"><button type="button" className="rounded bg-light-secondary px-gutter-lg py-gutter-xs font-label text-label-md text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary" disabled={saving} onClick={() => void save()}>{saving ? t("common.saving") : t("settings.saveOutOfOffice")}</button></div>
    </div>
  </section>;
}

import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { webmailClient } from "./WebmailApiClient";
import { ConfirmDialog } from "./ui";
import { vacationScript } from "./vacationScript";

type Script = { id: string; name: string; content: string; isActive?: boolean; is_active?: boolean };
const isActive = (script: Script) => Boolean(script.isActive ?? script.is_active);

export function SieveScriptSettings({ mailboxId }: { mailboxId: string }) {
  const { t } = useI18n();
  const [scripts, setScripts] = useState<Script[]>([]);
  const [name, setName] = useState("");
  const [scriptId, setScriptId] = useState<string | undefined>();
  const [content, setContent] = useState("keep;");
  const [error, setError] = useState("");
  const [vacationOn, setVacationOn] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [days, setDays] = useState(7);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const refresh = async () => setScripts(await webmailClient.getSieveScripts(mailboxId));
  useEffect(() => {
    let active = true;
    void webmailClient.getSieveScripts(mailboxId).then(result => { if (active) setScripts(result); }).catch(() => { if (active) setError(t("advanced.loadError")); });
    return () => { active = false; };
  }, [mailboxId, t]);
  const save = async (activate = false) => {
    setError("");
    try {
      const saved = await webmailClient.saveSieveScript(mailboxId, name, content, scriptId);
      setScriptId(saved.id);
      if (activate) await webmailClient.setSieveScriptActive(mailboxId, saved.id, true);
      await refresh();
    } catch (e: any) {
      const details = e?.details ?? e?.data?.details ?? {};
      const line = details.line?.[0] ?? details.line;
      const column = details.column?.[0] ?? details.column;
      setError(line && column ? `${t("advanced.line")} ${line}, ${t("advanced.column")} ${column}: ${e.message}` : e?.message ?? t("advanced.saveError"));
    }
  };
  const toggleVacation = async (enabled: boolean) => {
    setVacationOn(enabled);
    if (enabled) { setName(t("advanced.outOfOffice")); setContent(vacationScript(subject, message, days)); }
  };
  const saveVacation = async () => {
    const vacation = scripts.find(item => item.name === t("advanced.outOfOffice"));
    try {
      const saved = await webmailClient.saveSieveScript(mailboxId, t("advanced.outOfOffice"), vacationScript(subject, message, days), vacation?.id);
      await webmailClient.setSieveScriptActive(mailboxId, saved.id, vacationOn);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : t("advanced.saveError")); }
  };
  return <section className="flex min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" aria-label={t("advanced.filters")}>
    <h3 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("advanced.filters")}</h3>
    <div className="grid gap-gutter-sm">{scripts.map(script => <div key={script.id} className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-light-outline-variant p-gutter-md dark:border-dark-outline-variant">
      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-gutter-sm font-body text-body-md"><input type="checkbox" checked={isActive(script)} onChange={async e => { await webmailClient.setSieveScriptActive(mailboxId, script.id, e.target.checked); await refresh(); }} /> <span className="truncate">{script.name}</span></label>
      <button className="inline-flex min-h-11 items-center rounded border border-light-outline-variant px-gutter-md font-label text-label-sm dark:border-dark-outline-variant" type="button" onClick={() => { setScriptId(script.id); setName(script.name); setContent(script.content); }}>{t("rules.edit")}</button>
      <button className="inline-flex min-h-11 items-center rounded px-gutter-md font-label text-label-sm text-light-error dark:text-dark-error" type="button" onClick={() => setDeleteId(script.id)}>{t("rules.delete")}</button>
    </div>)}</div>
    <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("advanced.scriptName")} <input className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={name} onChange={e => setName(e.target.value)} /></label>
    <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("advanced.scriptContent")} <textarea className="min-h-48 rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md font-mono text-mono-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" aria-label={t("advanced.scriptContent")} rows={10} value={content} onChange={e => setContent(e.target.value)} /></label>
    <div className="flex flex-wrap gap-gutter-sm"><button className="inline-flex min-h-11 items-center rounded border border-light-outline-variant px-gutter-lg font-label text-label-md dark:border-dark-outline-variant" type="button" onClick={() => void save()}>{t("advanced.saveScript")}</button><button className="inline-flex min-h-11 items-center rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" type="button" onClick={() => void save(true)}>{t("advanced.saveActivate")}</button></div>
    {error && <div role="alert" className="rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md text-light-on-error-container dark:border-dark-error/40 dark:bg-dark-error-container/40 dark:text-dark-error">{error}</div>}
    <hr className="my-gutter-sm border-light-outline-variant dark:border-dark-outline-variant" /><h4 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("advanced.outOfOffice")}</h4>
    <label className="flex min-h-11 items-center gap-gutter-sm font-body text-body-md"><input aria-label={t("advanced.outOfOffice")} type="checkbox" checked={vacationOn} onChange={e => void toggleVacation(e.target.checked)} /> {t("advanced.enabled")}</label>
    <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("advanced.subject")} <input className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={subject} onChange={e => setSubject(e.target.value)} /></label>
    <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("advanced.message")} <textarea className="min-h-32 rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={message} onChange={e => setMessage(e.target.value)} /></label>
    <label className="grid max-w-xs gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("advanced.daysBetweenReplies")} <input className="min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" type="number" min={1} max={30} value={days} onChange={e => setDays(Number(e.target.value))} /></label>
    <button className="inline-flex min-h-11 items-center self-start rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" type="button" onClick={() => void saveVacation()}>{t("advanced.saveOutOfOffice")}</button>
    <ConfirmDialog open={!!deleteId} title={t("rules.deleteTitle")} message={t("advanced.deleteScriptConfirm")} tone="danger" onCancel={() => setDeleteId(null)} onConfirm={() => { if (deleteId) void webmailClient.deleteSieveScript(mailboxId, deleteId).then(refresh); setDeleteId(null); }} />
  </section>;
}

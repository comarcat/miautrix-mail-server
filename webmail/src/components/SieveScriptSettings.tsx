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
  return <section className="card" aria-label={t("advanced.filters")} style={{ marginBottom: 24 }}>
    <h3>{t("advanced.filters")}</h3>
    <div>{scripts.map(script => <div key={script.id} className="settings-device-row">
      <label><input type="checkbox" checked={isActive(script)} onChange={async e => { await webmailClient.setSieveScriptActive(mailboxId, script.id, e.target.checked); await refresh(); }} /> {script.name}</label>
      <button type="button" onClick={() => { setScriptId(script.id); setName(script.name); setContent(script.content); }}>{t("rules.edit")}</button>
      <button type="button" onClick={() => setDeleteId(script.id)}>{t("rules.delete")}</button>
    </div>)}</div>
    <label>{t("advanced.scriptName")} <input value={name} onChange={e => setName(e.target.value)} /></label>
    <label>{t("advanced.scriptContent")} <textarea aria-label={t("advanced.scriptContent")} rows={10} value={content} onChange={e => setContent(e.target.value)} /></label>
    <button type="button" onClick={() => void save()}>{t("advanced.saveScript")}</button> <button type="button" onClick={() => void save(true)}>{t("advanced.saveActivate")}</button>
    {error && <div role="alert">{error}</div>}
    <hr /><h4>{t("advanced.outOfOffice")}</h4>
    <label><input aria-label={t("advanced.outOfOffice")} type="checkbox" checked={vacationOn} onChange={e => void toggleVacation(e.target.checked)} /> {t("advanced.enabled")}</label>
    <label>{t("advanced.subject")} <input value={subject} onChange={e => setSubject(e.target.value)} /></label>
    <label>{t("advanced.message")} <textarea value={message} onChange={e => setMessage(e.target.value)} /></label>
    <label>{t("advanced.daysBetweenReplies")} <input type="number" min={1} max={30} value={days} onChange={e => setDays(Number(e.target.value))} /></label>
    <button type="button" onClick={() => void saveVacation()}>{t("advanced.saveOutOfOffice")}</button>
    <ConfirmDialog open={!!deleteId} title={t("rules.deleteTitle")} message={t("advanced.deleteScriptConfirm")} tone="danger" onCancel={() => setDeleteId(null)} onConfirm={() => { if (deleteId) void webmailClient.deleteSieveScript(mailboxId, deleteId).then(refresh); setDeleteId(null); }} />
  </section>;
}

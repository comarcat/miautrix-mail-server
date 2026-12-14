import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useI18n } from "../i18n";
import { webmailClient } from "./WebmailApiClient";

type MfaStatus = { enabled: boolean; enabledAt: string | null; recoveryCodesRemaining: number };
type Enrollment = { secret: string; otpauthUri: string };

export function MfaSecuritySettings() {
  const { t } = useI18n();
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [setup, setSetup] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = async () => setStatus(await webmailClient.getMfaStatus());
  useEffect(() => {
    let active = true;
    void webmailClient.getMfaStatus().then(result => { if (active) setStatus(result); }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : t("mfa.loadError")); });
    return () => { active = false; };
  }, [t]);
  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await operation(); } catch (e) { setError(e instanceof Error ? e.message : t("mfa.actionError")); }
    finally { setBusy(false); }
  };
  const begin = () => run(async () => setSetup(await webmailClient.startMfaEnrollment()));
  const verify = () => run(async () => {
    const codes = await webmailClient.confirmMfaEnrollment(code);
    setRecoveryCodes(codes);
    setAcknowledged(false);
    setSetup(null);
    setCode("");
    await refresh();
  });
  const disable = () => run(async () => {
    await webmailClient.disableMfa(password, code);
    setPassword(""); setCode(""); await refresh();
  });
  const regenerate = () => run(async () => {
    setRecoveryCodes(await webmailClient.regenerateMfaRecoveryCodes(code));
    setAcknowledged(false); setCode(""); await refresh();
  });
  const downloadCodes = () => {
    if (!recoveryCodes) return;
    const url = URL.createObjectURL(new Blob([recoveryCodes.join("\n")], { type: "text/plain" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "miautrix-recovery-codes.txt"; anchor.click(); URL.revokeObjectURL(url);
  };

  return <section className="card" style={{ marginBottom: 24 }} aria-labelledby="security-mfa-title">
    <h2 id="security-mfa-title">{t("mfa.title")}</h2>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <p>{status?.enabled ? t("mfa.enabled") : t("mfa.disabled")}</p>
    {setup && <div>
      <p>{t("mfa.scanQr")}</p><QRCodeSVG value={setup.otpauthUri} size={180} />
      <p>{t("mfa.manualKey")} <code>{setup.secret}</code></p>
      <label>{t("mfa.verificationCode")}<input className="input-base" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" /></label>
      <button className="btn btn-primary" type="button" disabled={busy || !code} onClick={() => void verify()}>{t("mfa.verify")}</button>
    </div>}
    {!setup && !status?.enabled && !recoveryCodes && <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void begin()}>{t("mfa.setup")}</button>}
    {status?.enabled && !recoveryCodes && <div>
      <label>{t("mfa.currentCode")}<input className="input-base" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" /></label>
      <label>{t("mfa.passwordToDisable")}<input className="input-base" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
      <button className="btn btn-secondary" type="button" disabled={busy || !code || !password} onClick={() => void disable()}>{t("mfa.disable")}</button>
      <button className="btn btn-secondary" type="button" disabled={busy || !code} onClick={() => void regenerate()}>{t("mfa.regenerate")}</button>
      <p>{t("mfa.codesRemaining", { count: status.recoveryCodesRemaining })}</p>
    </div>}
    {recoveryCodes && <div role="dialog" aria-modal="true" aria-labelledby="recovery-codes-title">
      <h3 id="recovery-codes-title">{t("mfa.saveCodes")}</h3><p>{t("mfa.codesShownOnce")}</p><pre>{recoveryCodes.join("\n")}</pre>
      <button className="btn btn-secondary" type="button" onClick={() => void navigator.clipboard.writeText(recoveryCodes.join("\n"))}>{t("mfa.copyCodes")}</button>
      <button className="btn btn-secondary" type="button" onClick={downloadCodes}>{t("mfa.downloadCodes")}</button>
      <label><input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} />{t("mfa.acknowledge")}</label>
      <button className="btn btn-primary" type="button" disabled={!acknowledged} onClick={() => setRecoveryCodes(null)}>{t("mfa.finish")}</button>
    </div>}
  </section>;
}

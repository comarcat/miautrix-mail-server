import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useI18n } from "../i18n";
import { webmailClient } from "./WebmailApiClient";
import { Check, Copy, Download, ShieldCheck } from "lucide-react";
import { Checkbox } from "./ui";

type MfaStatus = { enabled: boolean; enabledAt: string | null; recoveryCodesRemaining: number };
type Enrollment = { secret: string; otpauthUri: string };

export function MfaSecuritySettings({ initialSetup, initialRecoveryCodes }: { initialSetup?: Enrollment; initialRecoveryCodes?: string[] } = {}) {
  const { t } = useI18n();
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [setup, setSetup] = useState<Enrollment | null>(initialSetup ?? null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(initialRecoveryCodes ?? null);
  const [acknowledged, setAcknowledged] = useState(Boolean(initialRecoveryCodes));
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

  return <section className="grid w-full max-w-[768px] grid-cols-1 gap-gutter-xl rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest wide-desk:grid-cols-2" aria-label={setup ? t("mfa.headerTitle") : undefined} aria-labelledby={!setup ? "security-mfa-title" : undefined}>
    <div className="flex min-w-0 flex-col gap-gutter-lg wide-desk:border-r wide-desk:border-light-outline-variant wide-desk:pr-gutter-xl dark:wide-desk:border-dark-outline-variant">
      <div>
        <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">{t("mfa.stepOne")}</span>
        {!setup && <><h2 id="security-mfa-title" className="mt-gutter-xs font-headline text-headline-md text-light-primary dark:text-dark-primary">{t("mfa.title")}</h2><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{status?.enabled ? t("mfa.enabled") : t("mfa.disabled")}</p></>}
      </div>
      {error && <div role="alert" className="rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md text-light-on-error-container dark:border-dark-error/40 dark:bg-dark-error-container/40 dark:text-dark-error">{error}</div>}
      {setup ? <>
        <div><h3 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("mfa.scanQr")}</h3><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mfa.scanInstructions")}</p></div>
        <div className="flex flex-nowrap items-center gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><QRCodeSVG value={setup.otpauthUri} size={96} aria-label={t("mfa.qrLabel")} /><div className="flex min-w-0 flex-1 flex-col gap-gutter-xs"><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mfa.manualKey")}</span><code className="break-all font-mono text-mono-sm text-light-primary dark:text-dark-primary">{setup.secret}</code><button type="button" className="inline-flex min-h-8 items-center gap-gutter-xs self-start font-label text-label-sm text-light-secondary hover:underline dark:text-dark-secondary" onClick={() => void navigator.clipboard.writeText(setup.secret)}><Copy className="size-4" />{t("mfa.copySecret")}</button></div></div>
        <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("mfa.verificationCode")}<input placeholder="000 000" className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-mono text-title-md tracking-widest text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" /></label>
        <button className="min-h-11 self-start rounded bg-light-secondary px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-secondary hover:opacity-90 disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary" type="button" disabled={busy || !code} onClick={() => void verify()}>{t("mfa.verify")}</button>
      </> : !status?.enabled && !recoveryCodes ? <button className="min-h-11 self-start rounded bg-light-secondary px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary" type="button" disabled={busy} onClick={() => void begin()}>{t("mfa.setup")}</button> : status?.enabled && !recoveryCodes ? <div className="flex flex-col gap-gutter-md">
        <label className="grid gap-gutter-xs font-label text-label-md">{t("mfa.currentCode")}<input className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" /></label>
        <label className="grid gap-gutter-xs font-label text-label-md">{t("mfa.passwordToDisable")}<input className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
        <div className="flex flex-wrap gap-gutter-sm"><button className="min-h-11 rounded border border-light-outline-variant px-gutter-md font-label text-label-sm dark:border-dark-outline-variant" type="button" disabled={busy || !code || !password} onClick={() => void disable()}>{t("mfa.disable")}</button><button className="min-h-11 rounded border border-light-outline-variant px-gutter-md font-label text-label-sm dark:border-dark-outline-variant" type="button" disabled={busy || !code} onClick={() => void regenerate()}>{t("mfa.regenerate")}</button></div>
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mfa.codesRemaining", { count: status.recoveryCodesRemaining })}</p>
      </div> : null}
    </div>
    <div className="flex min-w-0 flex-col justify-between gap-gutter-lg">
      {recoveryCodes ? <>
        <div className="flex flex-col gap-gutter-sm"><span className="font-label text-label-sm text-light-flag-amber dark:text-dark-flag-amber">{t("mfa.stepTwo")}</span><h3 className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("mfa.saveCodes")}</h3><p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mfa.codesShownOnce")}</p>
          <div className="grid grid-cols-2 gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md font-mono text-mono-sm tabular-nums text-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-primary">{recoveryCodes.map(item => <span key={item}>{item}</span>)}</div>
          <div className="grid grid-cols-2 gap-gutter-sm"><button className="inline-flex min-h-11 items-center justify-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm font-label text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" type="button" onClick={() => void navigator.clipboard.writeText(recoveryCodes.join("\n"))}><Copy className="size-4" />{t("mfa.copyCodes")}</button><button className="inline-flex min-h-11 items-center justify-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm font-label text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" type="button" onClick={downloadCodes}><Download className="size-4" />{t("mfa.downloadCodes")}</button></div>
        </div>
        <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant"><label className="flex min-h-11 cursor-pointer items-center gap-gutter-sm font-body text-body-sm"><Checkbox checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} />{t("mfa.acknowledge")}</label><button className="inline-flex min-h-11 items-center justify-center gap-gutter-sm rounded bg-light-primary-container px-gutter-lg font-label text-label-lg text-light-on-primary disabled:opacity-50 dark:bg-dark-primary-container dark:text-dark-on-primary" type="button" disabled={!acknowledged} onClick={() => setRecoveryCodes(null)}><Check className="size-5" />{t("mfa.finish")}</button></div>
      </> : <div className="flex min-h-48 flex-col items-center justify-center rounded-md border border-dashed border-light-outline-variant p-gutter-xl text-center dark:border-dark-outline-variant"><ShieldCheck className="size-8 text-light-secondary dark:text-dark-secondary" aria-hidden="true" /><h3 className="mt-gutter-sm font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("mfa.recoveryTitle")}</h3><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mfa.recoveryPending")}</p></div>}
    </div>
  </section>;
}

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useI18n } from "../i18n";
import { webmailClient } from "./WebmailApiClient";
import { ConfirmDialog } from "./ui";

type Device = { id: string; name: string; createdAt: string; lastUsedAt: string | null };
export function DeviceSettings({ username: _username }: { username: string }) {
  const { t } = useI18n();
  const [devices, setDevices] = useState<Device[]>([]);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<Device | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const refresh = async () => setDevices(await webmailClient.listDevices());
  useEffect(() => {
    let active = true;
    void webmailClient.listDevices().then(result => { if (active) setDevices(result); }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : t("devices.loadError")); });
    return () => { active = false; };
  }, [t]);
  const create = async () => {
    try {
      const result = await webmailClient.createDevice(name, password, code);
      setToken(result.token); setCopied(false); setPassword(""); setCode(""); setName(""); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : t("devices.createError")); }
  };
  const revoke = async () => {
    if (!revokeTarget) return;
    try { await webmailClient.revokeDevice(revokeTarget.id); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : t("devices.revokeError")); }
    finally { setRevokeTarget(null); }
  };
  const copyToken = async () => { await navigator.clipboard.writeText(token); setCopied(true); };
  const serverUrl = `${window.location.origin}/dav/`;

  return <section className="flex w-full max-w-4xl flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" aria-labelledby="device-settings-title">
    <div><h2 id="device-settings-title" className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("devices.title")}</h2>
    <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("devices.description")}</p></div>
    {error && <div role="alert" className="rounded border border-light-error/40 bg-light-error-container/40 p-gutter-md text-light-on-error-container dark:border-dark-error/40 dark:bg-dark-error-container/40 dark:text-dark-error">{error}</div>}
    <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">{devices.map(device => <li key={device.id} className="flex flex-wrap items-center justify-between gap-gutter-md py-gutter-md">
      <span className="min-w-0 flex-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{device.name} · {t("devices.created", { date: new Date(device.createdAt).toLocaleDateString() })} · {device.lastUsedAt ? t("devices.lastUsed", { date: new Date(device.lastUsedAt).toLocaleString() }) : t("devices.never")}</span>
      <button type="button" className="inline-flex min-h-11 items-center justify-center rounded border border-light-outline-variant px-gutter-md font-label text-label-sm dark:border-dark-outline-variant" onClick={() => setRevokeTarget(device)}>{t("devices.revoke")}</button>
    </li>)}</ul>
    <h3 className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("devices.connect")}</h3>
    <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("devices.name")}<input className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={name} onChange={e => setName(e.target.value)} /></label>
    <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("devices.confirmPassword")}<input className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
    <label className="grid gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{t("devices.mfaCode")}<input className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" /></label>
    <button type="button" className="inline-flex min-h-11 items-center justify-center self-start rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary" onClick={() => void create()} disabled={!name || !password}>{t("devices.connect")}</button>
    {token && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-gutter-md" role="dialog" aria-modal="true" aria-labelledby="device-token-title">
      <div className="flex max-h-full w-full max-w-lg flex-col items-start gap-gutter-md overflow-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
      <h3 id="device-token-title" className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("devices.saveToken")}</h3><p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("devices.tokenOnce")}</p><code className="max-w-full break-all rounded bg-light-surface-container-low p-gutter-md font-mono text-mono-sm dark:bg-dark-surface-container-low">{token}</code>
      <button type="button" className="inline-flex min-h-11 items-center justify-center rounded border border-light-outline-variant px-gutter-md font-label text-label-sm dark:border-dark-outline-variant" onClick={() => void copyToken()}>{copied ? t("devices.copied") : t("devices.copy")}</button>
      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("devices.serverAddress", { url: serverUrl })}</p><QRCodeSVG aria-label={t("devices.qrServerOnly")} role="img" value={serverUrl} size={190} />
      <div className="flex flex-wrap gap-gutter-sm"><button type="button" className="inline-flex min-h-11 items-center justify-center rounded border border-light-outline-variant px-gutter-md font-label text-label-sm dark:border-dark-outline-variant" onClick={() => void webmailClient.downloadDeviceProfile(token)}>{t("devices.appleProfile")}</button>
      <button type="button" className="inline-flex min-h-11 items-center justify-center rounded bg-light-primary-container px-gutter-md font-label text-label-sm text-light-on-primary dark:bg-dark-primary-container dark:text-dark-on-primary" onClick={() => setToken("")}>{t("common.close")}</button></div>
      </div>
    </div>}
    <ConfirmDialog open={!!revokeTarget} title={t("devices.revokeTitle")} message={t("devices.revokeConfirm", { name: revokeTarget?.name ?? "" })} tone="danger" onCancel={() => setRevokeTarget(null)} onConfirm={() => void revoke()} />
  </section>;
}

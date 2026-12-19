import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useI18n } from "../i18n";
import { webmailClient } from "./WebmailApiClient";
import { ConfirmDialog } from "./ui";

type Device = { id: string; name: string; createdAt: string; lastUsedAt: string | null };
export function DeviceSettings({ username: _username, initialToken = "", initialDeviceName = "" }: { username: string; initialToken?: string; initialDeviceName?: string }) {
  const { t } = useI18n();
  const [devices, setDevices] = useState<Device[]>([]);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState(initialToken);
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

  return <section className={initialToken ? "flex min-h-screen w-full items-center justify-center bg-light-primary-container/20 p-gutter-xl dark:bg-dark-primary-container/20" : "flex w-full max-w-4xl flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"} aria-labelledby="device-settings-title">
    {!initialToken && <>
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
    <ConfirmDialog open={!initialToken && !!revokeTarget} title={t("devices.revokeTitle")} message={t("devices.revokeConfirm", { name: revokeTarget?.name ?? "" })} tone="danger" onCancel={() => setRevokeTarget(null)} onConfirm={() => void revoke()} />
    </>}
    {token && <div className={initialToken ? "w-full max-w-xl overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" : "fixed inset-0 z-50 grid place-items-center bg-black/40 p-gutter-md"} role="dialog" aria-modal="true" aria-labelledby="device-token-title">
      <div className="flex max-h-full w-full max-w-[576px] flex-col overflow-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
      <header className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant bg-light-surface-container-low px-gutter-xl py-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><h3 id="device-token-title" className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{initialDeviceName ? `${t("devices.connected")}: ${initialDeviceName}` : t("devices.saveToken")}</h3><button aria-label={t("common.close")} type="button" onClick={() => setToken("")} className="inline-flex size-8 items-center justify-center rounded text-light-on-surface-variant">×</button></header>
      <div className="flex flex-col gap-gutter-lg p-gutter-xl"><p role="alert" className="rounded bg-light-flag-amber-container p-gutter-md font-body text-body-sm text-light-on-flag-amber-container dark:bg-dark-flag-amber-container dark:text-dark-on-flag-amber-container">{t("devices.tokenOnce")}</p>
      <div className="flex flex-col gap-gutter-xs"><span className="font-label text-label-md text-light-on-surface">{t("devices.tokenLabel")}</span><div className="flex items-center justify-between gap-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><code className="min-w-0 truncate font-mono text-mono-md text-light-primary dark:text-dark-primary">{token}</code><button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-gutter-xs rounded bg-light-secondary px-gutter-md font-label text-label-sm text-light-on-secondary dark:bg-dark-secondary dark:text-dark-on-secondary" onClick={() => void copyToken()}>{copied ? t("devices.copied") : t("devices.copy")}</button></div></div>
      <div className="grid grid-cols-2 gap-gutter-md border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant"><div className="flex flex-col items-center gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md text-center dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><QRCodeSVG aria-label={t("devices.qrServerOnly")} role="img" value={serverUrl} size={84} /><span className="font-label text-label-sm">QR CalDAV / CardDAV</span></div><div className="flex flex-col justify-between gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><div><span className="block font-body text-title-sm">iPhone, iPad o Mac</span><span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("devices.profileDescription")}</span></div><button type="button" className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" onClick={() => void webmailClient.downloadDeviceProfile(token)}>{t("devices.appleProfile")}</button></div></div></div>
      <footer className="flex justify-end border-t border-light-outline-variant bg-light-surface-container-low px-gutter-xl py-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><button type="button" className="min-h-11 rounded bg-light-primary-container px-gutter-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary-container dark:text-dark-on-primary" onClick={() => setToken("")}>{t("devices.done")}</button></footer>
      </div>
    </div>}
  </section>;
}

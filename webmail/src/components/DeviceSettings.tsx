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

  return <section className="card" aria-labelledby="device-settings-title">
    <h2 id="device-settings-title">{t("devices.title")}</h2>
    <p>{t("devices.description")}</p>
    {error && <div role="alert" className="alert alert-error">{error}</div>}
    <ul>{devices.map(device => <li key={device.id} className="settings-device-row">
      <span>{device.name} · {t("devices.created", { date: new Date(device.createdAt).toLocaleDateString() })} · {device.lastUsedAt ? t("devices.lastUsed", { date: new Date(device.lastUsedAt).toLocaleString() }) : t("devices.never")}</span>
      <button type="button" className="btn btn-secondary" onClick={() => setRevokeTarget(device)}>{t("devices.revoke")}</button>
    </li>)}</ul>
    <h3>{t("devices.connect")}</h3>
    <label>{t("devices.name")}<input className="input-base" value={name} onChange={e => setName(e.target.value)} /></label>
    <label>{t("devices.confirmPassword")}<input className="input-base" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
    <label>{t("devices.mfaCode")}<input className="input-base" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" /></label>
    <button type="button" className="btn btn-primary" onClick={() => void create()} disabled={!name || !password}>{t("devices.connect")}</button>
    {token && <div role="dialog" aria-modal="true" aria-labelledby="device-token-title">
      <h3 id="device-token-title">{t("devices.saveToken")}</h3><p>{t("devices.tokenOnce")}</p><code>{token}</code>
      <button type="button" className="btn btn-secondary" onClick={() => void copyToken()}>{copied ? t("devices.copied") : t("devices.copy")}</button>
      <p>{t("devices.serverAddress", { url: serverUrl })}</p><QRCodeSVG aria-label={t("devices.qrServerOnly")} role="img" value={serverUrl} size={190} />
      <button type="button" className="btn btn-secondary" onClick={() => void webmailClient.downloadDeviceProfile(token)}>{t("devices.appleProfile")}</button>
      <button type="button" className="btn btn-primary" onClick={() => setToken("")}>{t("common.close")}</button>
    </div>}
    <ConfirmDialog open={!!revokeTarget} title={t("devices.revokeTitle")} message={t("devices.revokeConfirm", { name: revokeTarget?.name ?? "" })} tone="danger" onCancel={() => setRevokeTarget(null)} onConfirm={() => void revoke()} />
  </section>;
}

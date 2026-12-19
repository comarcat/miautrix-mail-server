import { useEffect, useState } from "react";
import { useI18n } from "../../i18n";
import { webmailClient } from "../WebmailApiClient";
import { shellIcons } from "../ui/icons";

type Device = { id: string; name: string; createdAt: string; lastUsedAt: string | null };

export function ConnectedDevicesCard({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const SmartphoneIcon = shellIcons.devices;
  const [devices, setDevices] = useState<Device[]>([]);
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    let active = true;
    void webmailClient.listDevices().then((items) => { if (active) setDevices(items); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  return <section className={compact ? "rounded-md border border-light-outline-variant bg-light-surface-container-low divide-y divide-light-outline-variant" : "flex min-w-0 flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"} aria-labelledby="settings-connected-devices-title">
    {!compact && <div><h2 id="settings-connected-devices-title" className="font-headline text-title-lg text-light-primary dark:text-dark-primary">{t("settings.connectedDevices")}</h2><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.connectedDevicesDescription")}</p></div>}
    <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">{devices.slice(0, compact ? 1 : undefined).map((device) => <li key={device.id} className="p-gutter-md flex items-center justify-between gap-gutter-md"><div className="flex items-center gap-gutter-md"><SmartphoneIcon className="size-6 text-light-primary" aria-hidden="true" /><div className="flex flex-col"><span className="font-body text-title-sm text-light-on-surface">{device.name}</span><span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{device.lastUsedAt ? t("devices.lastUsed", { date: new Date(device.lastUsedAt).toLocaleString() }) : t("devices.never")}</span></div></div><button type="button" className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error font-label text-label-sm">{t("devices.revoke")}</button></li>)}</ul>
    {!compact && <div className="flex flex-wrap items-center justify-end gap-gutter-md border-t border-light-outline-variant pt-gutter-md dark:border-dark-outline-variant"><button type="button" className="font-label text-label-md text-light-secondary hover:underline dark:text-dark-secondary" onClick={() => { setDownloadError(""); void webmailClient.downloadAttachment("/api/v1/webmail/mobileconfig", "miautrix-mail.mobileconfig").catch((e: unknown) => setDownloadError(e instanceof Error ? e.message : t("settings.downloadError"))); }}>{t("pwa.installDeviceInstructions")}</button></div>}
    {downloadError && <p role="alert" className="text-body-sm text-light-error dark:text-dark-error">{downloadError}</p>}
  </section>;
}

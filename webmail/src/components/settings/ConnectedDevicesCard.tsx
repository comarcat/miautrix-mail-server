import { useEffect, useState } from "react";
import { useI18n } from "../../i18n";
import { webmailClient } from "../WebmailApiClient";
import { shellIcons } from "../ui/icons";

type Device = { id: string; name: string; createdAt: string; lastUsedAt: string | null };

export function ConnectedDevicesCard({ compact = false, onOpenDevices }: { compact?: boolean; onOpenDevices?: () => void }) {
  const { t } = useI18n();
  const SmartphoneIcon = shellIcons.devices;
  const [devices, setDevices] = useState<Device[]>([]);
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    let active = true;
    void webmailClient.listDevices().then((items) => { if (active) setDevices(items); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const downloadProfile = () => { setDownloadError(""); void webmailClient.downloadAttachment("/api/v1/webmail/mobileconfig", "miautrix-mail.mobileconfig").catch((e: unknown) => setDownloadError(e instanceof Error ? e.message : t("settings.downloadError"))); };
  return <section className={compact ? "rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low divide-y divide-light-outline-variant dark:divide-dark-outline-variant" : "flex min-w-0 flex-col gap-gutter-md"} aria-labelledby="settings-connected-devices-title">
    {!compact && <div className="flex flex-wrap items-center justify-between gap-gutter-md"><div><h2 id="settings-connected-devices-title" className="font-headline text-title-lg text-light-primary dark:text-dark-on-surface dark:text-dark-primary">{t("settings.connectedDevices")}</h2><p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("settings.connectedDevicesDescription")}</p></div><div className="flex items-center gap-gutter-sm"><button type="button" onClick={downloadProfile} className="min-h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest px-gutter-md font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{t("settings.deviceProfile")}</button><button type="button" onClick={onOpenDevices} className="min-h-9 rounded bg-light-primary-container px-gutter-md font-label text-label-sm text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary">{t("settings.connectDevice")}</button></div></div>}
    <ul className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low dark:divide-dark-outline-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low">{devices.slice(0, compact ? 1 : undefined).map((device) => <li key={device.id} className="p-gutter-md flex items-center justify-between gap-gutter-md"><div className="flex items-center gap-gutter-md"><SmartphoneIcon className="size-6 text-light-primary dark:text-dark-on-surface" aria-hidden="true" /><div className="flex flex-col"><span className="font-body text-title-sm text-light-on-surface dark:text-dark-on-surface">{device.name}</span><span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">{device.lastUsedAt ? t("devices.lastUsedShort", { date: new Date(device.lastUsedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) }) : t("devices.never")}</span></div></div><button type="button" className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest text-light-error dark:text-dark-error font-label text-label-sm">{t("devices.revoke")}</button></li>)}</ul>
    {downloadError && <p role="alert" className="text-body-sm text-light-error dark:text-dark-error">{downloadError}</p>}
  </section>;
}

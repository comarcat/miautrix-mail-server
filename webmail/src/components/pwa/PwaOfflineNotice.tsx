import { CloudOff } from "lucide-react";
import { useI18n } from "../../i18n";

export function PwaOfflineNotice({ online }: { online: boolean }) {
  const { t } = useI18n();
  if (online) return null;

  return (
    <div className="pwa-status-banner pwa-offline-banner" role="status">
      <CloudOff size={18} aria-hidden="true" />
      <span>{t("pwa.offlineMessage")}</span>
    </div>
  );
}

import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { shellIcons } from "./ui/icons";
import { useI18n } from "../i18n";

export interface SystemNoticesProps {
  updateAvailable?: boolean;
  maintenance?: boolean;
  offline?: boolean;
  onReload?: () => void;
}

export function SystemNotices({ updateAvailable = false, maintenance = false, offline = false, onReload }: SystemNoticesProps) {
  const { t } = useI18n();
  const UpdateIcon = shellIcons.refresh;
  const MaintenanceIcon = shellIcons.maintenance;
  return <div className="z-20 flex flex-col">
    {offline && <Banner className="justify-start gap-gutter-sm" tone="info"><shellIcons.cloudOff size={18} aria-hidden="true" /><span>{t("pwa.referenceOfflineMessage")}</span></Banner>}
    {maintenance && <Banner className="justify-start gap-gutter-sm" tone="info"><MaintenanceIcon size={18} aria-hidden="true" /><span>{t("notices.maintenance")}</span></Banner>}
    {updateAvailable && <Banner tone="success"><div className="flex items-center gap-gutter-sm"><UpdateIcon size={18} aria-hidden="true" /><span>{t("nav.updateAvailable")}</span></div><Button className="h-7 min-h-7 shrink-0 px-gutter-md py-gutter-xs text-label-md" onClick={onReload}>{t("nav.reload")}</Button></Banner>}
  </div>;
}

import { useI18n } from "../../i18n";
import { shellIcons } from "../ui/icons";

export function PwaOfflineNotice({ online }: { online: boolean }) {
  const { t } = useI18n();
  if (online) return null;
  const CloudOff = shellIcons.cloudOff;

  return (
    <div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant bg-light-flag-amber-container px-gutter-lg py-gutter-sm text-light-on-flag-amber-container dark:border-dark-outline-variant dark:bg-dark-flag-amber-container dark:text-dark-on-flag-amber-container" role="status">
      <div className="flex items-center gap-gutter-sm"><CloudOff size={18} aria-hidden="true" /><span className="font-body text-body-md">{t("pwa.referenceOfflineMessage")}</span></div>
      <span className="hidden shrink-0 items-center gap-gutter-xs font-label text-label-md sm:inline-flex"><span className="text-body-md" aria-hidden="true">↻</span>{t("pwa.retrying")}</span>
    </div>
  );
}

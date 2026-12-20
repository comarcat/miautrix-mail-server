import { useI18n } from "../../i18n";
import { Button } from "../ui/Button";
import { shellIcons } from "../ui/icons";

export function PwaNotificationPrompt({ onDismiss, onEnable }: { onDismiss: () => void; onEnable: () => void }) {
  const { t } = useI18n();
  const Bell = shellIcons.notifications;
  return <section aria-labelledby="pwa-notifications-title" className="rounded-md border border-light-secondary/40 bg-light-surface-container-lowest p-gutter-lg shadow-sm flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest">
      <div className="flex items-start gap-gutter-md">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container"><Bell size={20} aria-hidden="true" /></div>
      <div className="flex flex-col gap-gutter-xs"><h2 id="pwa-notifications-title" className="font-headline text-title-sm text-light-primary dark:text-dark-on-surface">{t("pwa.notificationsTitle")}</h2><p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("pwa.notificationsDescription")}</p></div>
    </div>
    <div className="flex items-center justify-between gap-gutter-sm"><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("pwa.notificationsPermissionHint")}</span><div className="flex shrink-0 items-center gap-gutter-xs"><Button variant="secondary" className="h-7 min-h-7 px-gutter-md py-0 text-label-md" onClick={onDismiss}>{t("pwa.notificationsLater")}</Button><Button onClick={onEnable} className="h-7 min-h-7 px-gutter-md py-0 text-label-md dark:bg-dark-secondary dark:text-dark-on-secondary">{t("pwa.notificationsEnable")}</Button></div></div>
  </section>;
}

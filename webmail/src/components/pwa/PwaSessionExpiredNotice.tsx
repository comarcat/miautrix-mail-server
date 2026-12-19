import { useI18n } from "../../i18n";
import { shellIcons } from "../ui/icons";

export function PwaSessionExpiredNotice() {
  const { t } = useI18n();
  const LockKeyhole = shellIcons.security;
  return (
    <section className="mb-gutter-md flex items-start gap-gutter-md rounded-md border border-light-error bg-light-error-container p-gutter-md text-light-on-error-container dark:border-dark-error dark:bg-dark-error-container dark:text-dark-on-error-container" role="status" aria-labelledby="pwa-session-expired-title">
      <LockKeyhole size={20} className="shrink-0" aria-hidden="true" />
      <div>
        <h2 id="pwa-session-expired-title" className="mb-gutter-xs font-headline text-title-md">{t("pwa.sessionExpiredTitle")}</h2>
        <p className="font-body text-body-md">{t("pwa.sessionExpiredMessage")}</p>
      </div>
    </section>
  );
}

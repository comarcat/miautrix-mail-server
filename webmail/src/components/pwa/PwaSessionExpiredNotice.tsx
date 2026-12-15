import { LockKeyhole } from "lucide-react";
import { useI18n } from "../../i18n";

export function PwaSessionExpiredNotice() {
  const { t } = useI18n();
  return (
    <section className="pwa-session-expired" role="status" aria-labelledby="pwa-session-expired-title">
      <LockKeyhole size={20} aria-hidden="true" />
      <div>
        <h2 id="pwa-session-expired-title">{t("pwa.sessionExpiredTitle")}</h2>
        <p>{t("pwa.sessionExpiredMessage")}</p>
      </div>
    </section>
  );
}

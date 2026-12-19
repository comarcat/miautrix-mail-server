import { useI18n } from "../../../i18n";
import { settingsIcons } from "../../ui/icons";

export function PasswordSessionsCard() {
  const { t } = useI18n();
  const devices = [settingsIcons.monitor, settingsIcons.smartphone, settingsIcons.mail];

  return <section aria-labelledby="sessions-card-title" className="mt-gutter-xl flex min-h-[250px] flex-col rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
    <div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant bg-light-surface-container-low px-gutter-xl py-[18px] dark:border-dark-outline-variant dark:bg-dark-surface-container-low">
      <h2 id="sessions-card-title" className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("password.sessionsHeading")}</h2>
      <button type="button" disabled className="min-h-9 rounded border border-light-error px-gutter-md font-label text-label-md text-light-error opacity-50">{t("password.sessionsCloseAllDisabled")}</button>
    </div>
    <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
      {devices.map((Icon, index) => <div key={index} className={`flex min-h-[68px] items-center justify-between gap-gutter-md px-gutter-xl py-gutter-md ${index === 1 ? "bg-light-surface-container-low/50 dark:bg-dark-surface-container-low/50" : ""}`}>
        <div className="flex items-center gap-gutter-md"><Icon className="size-5 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" /><span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("password.sessionRowUnavailable")}</span></div>
        {index === 0 ? <span className="rounded-full bg-light-surface-container-high px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant">{t("password.sessionUnavailableBadge")}</span> : <button type="button" disabled className="min-h-8 rounded border border-light-outline-variant px-gutter-sm font-label text-label-sm text-light-error opacity-50 dark:border-dark-outline-variant">{t("password.sessionActionUnavailable")}</button>}
      </div>)}
    </div>
    <p className="border-t border-light-outline-variant px-gutter-xl py-gutter-md font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:text-dark-on-surface-variant">{t("password.sessionsLaterVersion")}</p>
  </section>;
}

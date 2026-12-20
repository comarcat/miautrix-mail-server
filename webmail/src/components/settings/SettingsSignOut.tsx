import { useI18n } from "../../i18n";

export function SettingsSignOut({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useI18n();
  return <button type="button" className="mt-gutter-lg flex min-h-11 w-full items-center justify-center gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md font-label text-label-md text-light-error dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-error desk:hidden" onClick={onSignOut}>{t("nav.signOut")}</button>;
}

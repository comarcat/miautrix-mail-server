import { useI18n } from "../../i18n";

export interface SpinnerProps {
  label?: string;
}

export function Spinner({ label }: SpinnerProps) {
  const { t } = useI18n();
  return (
    <span
      role="status"
      aria-label={label ?? t("state.loading")}
      className="ui-spinner"
    />
  );
}

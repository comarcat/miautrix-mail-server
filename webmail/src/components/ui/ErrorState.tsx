import { useI18n } from "../../i18n";
import { Button } from "./Button";

export interface ErrorStateProps {
  onRetry: () => void;
  message?: string;
}

export function ErrorState({ onRetry, message }: ErrorStateProps) {
  const { t } = useI18n();
  return (
    <div role="alert" className="ui-error">
      <span>{message ?? t("state.error")}</span>
      <Button onClick={onRetry}>{t("common.retry")}</Button>
    </div>
  );
}

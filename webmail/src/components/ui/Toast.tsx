import type { ReactNode } from "react";
import { useI18n } from "../../i18n";

export interface ToastProps {
  children: ReactNode;
  onClose?: () => void;
}

export function Toast({ children, onClose }: ToastProps) {
  const { t } = useI18n();
  return (
    <div role="status" className="ui-toast">
      {children}
      {onClose && (
        <button type="button" aria-label={t("common.close")} onClick={onClose}>
          ×
        </button>
      )}
    </div>
  );
}

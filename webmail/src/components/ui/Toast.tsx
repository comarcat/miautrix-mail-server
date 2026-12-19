import type { ReactNode } from "react";
import { useI18n } from "../../i18n";

export interface ToastProps {
  children: ReactNode;
  onClose?: () => void;
  className?: string;
}

export function Toast({ children, onClose, className = "" }: ToastProps) {
  const { t } = useI18n();
  return (
    <div role="status" className={`ui-toast ${className}`}>
      {children}
      {onClose && (
        <button type="button" aria-label={t("common.close")} onClick={onClose}>
          ×
        </button>
      )}
    </div>
  );
}

import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n";

export interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  initialFocus?: "dialog" | "first-control";
  testId?: string;
  titleId?: string;
  hideHeader?: boolean;
  backdropClassName?: string;
  style?: CSSProperties;
}

const focusableSelector = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function Dialog({
  open,
  title,
  onClose,
  children,
  className = "",
  ariaLabel,
  initialFocus = "dialog",
  testId,
  titleId: providedTitleId,
  hideHeader = false,
  backdropClassName = "",
  style,
}: DialogProps) {
  const generatedTitleId = useId();
  const titleId = providedTitleId ?? generatedTitleId;
  const [dialogElement, setDialogElement] = useState<HTMLElement | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    if (!open || !dialogElement) return undefined;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusTarget =
      initialFocus === "first-control"
        ? dialogElement.querySelector<HTMLElement>(focusableSelector)
        : dialogElement;
    focusTarget?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const controls = [
        ...dialogElement.querySelectorAll<HTMLElement>(focusableSelector),
      ];
      if (controls.length === 0) {
        event.preventDefault();
        dialogElement.focus();
        return;
      }

      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!dialogElement.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === dialogElement)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [dialogElement, initialFocus, onClose, open]);

  if (!open) return null;

  return createPortal(
    <div
      className={`ui-dialog-backdrop ${backdropClassName}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={setDialogElement}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabel ? undefined : titleId}
        aria-label={ariaLabel}
        className={`ui-dialog ${className}`}
        data-testid={testId}
        style={style}
      >
        {!hideHeader && <header className="ui-dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="ui-dialog-close"
            aria-label={t("common.close")}
            onClick={onClose}
          >
            ×
          </button>
        </header>}
        {children}
      </section>
    </div>,
    document.body,
  );
}

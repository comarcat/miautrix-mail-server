import { useState, type ReactNode } from "react";
import { useI18n } from "../../i18n";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  requireText?: string;
  input?: { label: string; initialValue?: string; placeholder?: string };
  titleId?: string;
  className?: string;
  backdropClassName?: string;
  onConfirm: (value?: string) => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  if (!props.open) return null;
  return <ConfirmDialogContent {...props} />;
}

function ConfirmDialogContent({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = "default",
  requireText,
  input,
  titleId,
  className,
  backdropClassName,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [value, setValue] = useState(input?.initialValue ?? "");
  const { t } = useI18n();
  const valid =
    (!requireText || value === requireText) &&
    (!input || value.trim().length > 0);

  const submit = () => {
    if (valid) void onConfirm(input || requireText ? value : undefined);
  };

  return (
    <Dialog
      open={open}
      title={title}
      titleId={titleId}
      backdropClassName={backdropClassName}
      onClose={onCancel}
      initialFocus="first-control"
      className={`ui-confirm-dialog ${className ?? ""}`}
    >
      <div className="ui-confirm-message">{message}</div>
      {input && (
        <label className="ui-confirm-field">
          {input.label}
          <input
            autoFocus
            className="ui-field"
            value={value}
            placeholder={input.placeholder}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
          />
        </label>
      )}
      {requireText && !input && (
        <label className="ui-confirm-field">
          {t("confirm.typeToContinue", { value: requireText })}
          <input
            className="ui-field"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
      )}
      <footer className="ui-dialog-actions">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel ?? t("common.cancel")}
        </Button>
        <Button
          className={tone === "danger" ? "danger" : ""}
          variant={tone === "danger" ? "destructive" : "primary"}
          disabled={!valid}
          onClick={submit}
        >
          {confirmLabel ?? t("common.confirm")}
        </Button>
      </footer>
    </Dialog>
  );
}

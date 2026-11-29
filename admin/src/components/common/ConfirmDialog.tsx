import React, { useEffect, useRef, useState } from 'react';

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  requireText?: string;
  input?: { label: string; initialValue?: string; placeholder?: string };
  onConfirm: (value?: string) => void | Promise<void>;
  onCancel: () => void;
};

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'default',
  requireText,
  input,
  onConfirm,
  onCancel,
}) => {
  const [value, setValue] = useState(input?.initialValue ?? '');
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const valid = (!requireText || value === requireText) && (!input || value.length > 0);
  const currentRef = useRef({ onCancel, onConfirm, input, requireText, value });
  currentRef.current = { onCancel, onConfirm, input, requireText, value };

  useEffect(() => {
    if (!open) return;
    setValue(input?.initialValue ?? '');
    (input ? inputRef.current : confirmRef.current)?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      const current = currentRef.current;
      const isValid = (!current.requireText || current.value === current.requireText) &&
        (!current.input || current.value.length > 0);
      if (event.key === 'Escape') {
        event.preventDefault();
        current.onCancel();
      } else if (event.key === 'Enter' && isValid) {
        event.preventDefault();
        void current.onConfirm(current.input ? current.value : undefined);
      } else if (event.key === 'Tab') {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled)',
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
      >
        <div className="modal-header">
          <h2 id="confirm-dialog-title" className="modal-title">{title}</h2>
        </div>
        <div className="modal-body">
          <div>{message}</div>
          {input && (
            <label className="form-label">
              {input.label}
              <input
                ref={inputRef}
                className="input"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={input.placeholder}
              />
            </label>
          )}
          {requireText && !input && (
            <label className="form-label">
              Type {requireText} to continue
              <input
                ref={inputRef}
                className="input"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                aria-label={`Type ${requireText} to continue`}
              />
            </label>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            disabled={!valid}
            onClick={() => void onConfirm(input ? value : undefined)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

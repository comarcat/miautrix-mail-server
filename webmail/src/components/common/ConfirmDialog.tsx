import React, { useEffect, useRef, useState, type ReactNode } from 'react';

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  requireText?: string;
  input?: { label: string; initialValue?: string; placeholder?: string };
  onConfirm: (value?: string) => void | Promise<void>;
  onCancel: () => void;
};

export function ConfirmDialog({
  open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  tone = 'default', requireText, input, onConfirm, onCancel,
}: ConfirmDialogProps) {
  const [value, setValue] = useState(input?.initialValue ?? '');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = React.useId();
  const valid = (!requireText || value === requireText) && (!input || value.trim().length > 0);

  useEffect(() => {
    if (!open) return;
    setValue(input?.initialValue ?? '');
    ((input || requireText) ? inputRef.current : cancelRef.current)?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
      if (event.key === 'Enter' && valid) {
        event.preventDefault();
        void onConfirm(input || requireText ? value : undefined);
      }
      if (event.key === 'Tab') {
        const first = (input || requireText) ? inputRef.current : cancelRef.current;
        const last = document.getElementById(`${titleId}-confirm`);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          (last as HTMLButtonElement | null)?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, input, requireText, value, valid, onCancel, onConfirm, titleId]);

  if (!open) return null;
  return (
    <div className="wm-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <section className="wm-modal-panel wm-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="wm-modal-header"><h2 id={titleId}>{title}</h2></header>
        <div className="wm-confirm-dialog-body">
          <div>{message}</div>
          {input && <label>{input.label}<input ref={inputRef} value={value} placeholder={input.placeholder}
            onChange={(event) => setValue(event.target.value)} /></label>}
          {requireText && !input && <label>Type {requireText} to continue<input ref={inputRef} value={value}
            onChange={(event) => setValue(event.target.value)} /></label>}
        </div>
        <footer className="wm-modal-footer">
          <button ref={cancelRef} type="button" onClick={onCancel}>{cancelLabel}</button>
          <button id={`${titleId}-confirm`} type="button" className={tone === 'danger' ? 'danger' : ''}
            disabled={!valid} onClick={() => void onConfirm(input || requireText ? value : undefined)}>{confirmLabel}</button>
        </footer>
      </section>
    </div>
  );
}

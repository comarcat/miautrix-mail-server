import React, { ReactNode, useEffect, useRef, useState } from 'react';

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

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  tone = 'default', requireText, input, onConfirm, onCancel,
}) => {
  const [value, setValue] = useState(input?.initialValue ?? '');
  const dialog = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setValue(input?.initialValue ?? '');
    (input ? inputRef.current : dialog.current)?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
      if (event.key === 'Enter' && valid) { event.preventDefault(); void onConfirm(value); }
      if (event.key === 'Tab' && dialog.current) {
        const controls = Array.from(dialog.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled])',
        ));
        if (!controls.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel, onConfirm, value]);

  const valid = !requireText || value === requireText;
  if (!open) return null;
  return (
    <div className="modal-backdrop">
      <div className="modal-card" role="dialog" aria-modal="true"
        aria-labelledby="confirm-dialog-title" ref={dialog} tabIndex={-1}>
        <div className="modal-header">
          <h2 className="modal-title" id="confirm-dialog-title">{title}</h2>
        </div>
        <div className="modal-body">
          <div>{message}</div>
          {requireText && <label className="form-field">
            <span>{input?.label ?? `Type ${requireText} to confirm`}</span>
            <input ref={inputRef} className="input-text" value={value}
              placeholder={input?.placeholder} onChange={event => setValue(event.target.value)} />
          </label>}
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onCancel}>{cancelLabel}</button>
          <button className={tone === 'danger' ? 'btn btn-danger' : 'btn btn-primary'}
            disabled={!valid} onClick={() => void onConfirm(value)}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
};

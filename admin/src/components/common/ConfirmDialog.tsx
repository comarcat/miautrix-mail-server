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

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  tone = 'default', requireText, input, onConfirm, onCancel,
}) => {
  const [value, setValue] = useState(input?.initialValue ?? '');
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) { setValue(input?.initialValue ?? ''); cancelRef.current?.focus(); }
  }, [open, input?.initialValue]);
  if (!open) return null;
  const valid = !requireText || value === requireText;
  const confirm = () => { if (valid) void onConfirm(input ? value : undefined); };
  return (
    <div className="modal-backdrop">
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
        <header className="modal-header"><h2 className="modal-title" id="confirm-dialog-title">{title}</h2></header>
        <div className="modal-body">
          <div>{message}</div>
          {requireText && <label className="form-label">Type {requireText} to confirm<input className="input-text" value={value} onChange={event => setValue(event.target.value)} autoComplete="off" /></label>}
          {input && <label className="form-label">{input.label}<input className="input-text" value={value} placeholder={input.placeholder} onChange={event => setValue(event.target.value)} /></label>}
          <footer className="modal-footer">
            <button ref={cancelRef} className="btn btn-secondary" onClick={onCancel}>{cancelLabel}</button>
            <button className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} disabled={!valid} onClick={confirm}>{confirmLabel}</button>
          </footer>
        </div>
      </section>
    </div>
  );
};

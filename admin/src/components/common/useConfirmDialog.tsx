import { useCallback, useState } from 'react';
import { ConfirmDialog, ConfirmDialogProps } from './ConfirmDialog';

type Confirmation = Pick<ConfirmDialogProps, 'title' | 'message' | 'tone' | 'requireText'>;

export function useConfirmDialog() {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [resolveConfirmation, setResolveConfirmation] = useState<((confirmed: boolean) => void) | null>(null);
  const ask = useCallback((options: Confirmation) => new Promise<boolean>((resolve) => {
    setConfirmation(options);
    setResolveConfirmation(() => resolve);
  }), []);
  const dialog = confirmation && (
    <ConfirmDialog
      open
      {...confirmation}
      onConfirm={() => {
        resolveConfirmation?.(true);
        setConfirmation(null);
      }}
      onCancel={() => {
        resolveConfirmation?.(false);
        setConfirmation(null);
      }}
    />
  );
  return { ask, dialog };
}

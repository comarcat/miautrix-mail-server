import { Button } from '../ui';

interface Props {
  sendLabel: string; discardLabel: string; saveLabel: string; closeLabel: string; attachLabel: string;
  onSend: () => void; onDiscard: () => void; onSave: () => void; onClose: () => void; onAttach: () => void;
  saving: boolean;
}

export function ComposeFooter({ sendLabel, discardLabel, saveLabel, closeLabel, attachLabel, onSend, onDiscard, onSave, onClose, onAttach, saving }: Props) {
  return <footer className="compose-footer">
    <Button type="button" onClick={onClose} variant="ghost" className="compose-close-button">{closeLabel}</Button>
    <Button type="button" onClick={onAttach} variant="secondary" className="compose-mobile-attach">{attachLabel}</Button>
    <Button type="button" onClick={onSave} variant="secondary" disabled={saving}>{saveLabel}</Button>
    <Button type="button" onClick={onDiscard} variant="destructive" className="compose-desktop-discard">{discardLabel}</Button>
    <Button type="button" onClick={onSend}>{sendLabel}</Button>
  </footer>;
}

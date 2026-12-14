import type { ReactNode } from "react";
import { Dialog } from "./Dialog";

export interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
}: BottomSheetProps) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      className="ui-bottom-sheet-dialog"
    >
      <div className="ui-bottom-sheet">{children}</div>
    </Dialog>
  );
}

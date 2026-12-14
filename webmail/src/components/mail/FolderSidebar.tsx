import type { CSSProperties, ReactNode } from "react";
import { useI18n } from "../../i18n";
export function FolderSidebar({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const { t } = useI18n();
  return (
    <aside className={`wm-sidebar ${className}`} aria-label={t("mail.foldersSidebar")} style={style}>
      {children}
    </aside>
  );
}

import type { CSSProperties, ReactNode } from "react";
import { useI18n } from "../../i18n";
export function FolderSidebar({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const { t } = useI18n();
  return (
    <aside className={`flex min-h-0 flex-col gap-4 overflow-y-auto ${className}`} aria-label={t("mail.foldersSidebar")} style={style}>
      {children}
    </aside>
  );
}

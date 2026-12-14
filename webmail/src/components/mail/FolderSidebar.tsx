import type { CSSProperties, ReactNode } from "react";
export function FolderSidebar({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <aside className={`wm-sidebar ${className}`} aria-label="Folders Sidebar" style={style}>
      {children}
    </aside>
  );
}

import type { RegionProps } from "./types";
export function FolderSidebar({ children }: RegionProps) {
  return (
    <aside className="wm-sidebar" aria-label="Folders Sidebar">
      {children}
    </aside>
  );
}

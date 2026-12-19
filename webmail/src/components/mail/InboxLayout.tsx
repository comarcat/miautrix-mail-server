import type { ReactNode } from "react";
export function InboxLayout({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`grid min-h-0 flex-1 grid-cols-[360px_4px_minmax(0,1fr)] overflow-hidden bg-light-surface dark:bg-dark-surface max-md:grid-cols-1 ${className}`}>{children}</div>;
}

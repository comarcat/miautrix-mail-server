import type { ReactNode } from "react";
export function InboxLayout({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`inbox-grid ${className}`}>{children}</div>;
}

import type { CSSProperties, ReactNode } from "react";
export function InboxLayout({ children, className = "", listWidth = 380 }: { children: ReactNode; className?: string; listWidth?: number }) {
  return <div data-testid="inbox-layout" style={{ "--list-width": `${listWidth}px` } as CSSProperties} className={`grid min-h-0 flex-1 grid-cols-[minmax(0,var(--list-width))_4px_minmax(0,1fr)] overflow-hidden bg-light-surface dark:bg-dark-surface max-md:grid-cols-1 ${className}`}>{children}</div>;
}

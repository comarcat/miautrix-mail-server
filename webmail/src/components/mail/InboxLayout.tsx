import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
export function InboxLayout({ children, className = "", listWidth = 380, onContainerWidthChange }: { children: ReactNode; className?: string; listWidth?: number; onContainerWidthChange?: (width: number) => void }) {
  const layoutRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layout = layoutRef.current;
    if (!layout || !onContainerWidthChange || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => onContainerWidthChange(entry.contentRect.width));
    observer.observe(layout);
    return () => observer.disconnect();
  }, [onContainerWidthChange]);
  return <div ref={layoutRef} data-testid="inbox-layout" style={{ "--list-width": `${listWidth}px` } as CSSProperties} className={`grid min-h-0 flex-1 grid-cols-[minmax(0,var(--list-width))_4px_minmax(0,1fr)] overflow-hidden bg-light-surface dark:bg-dark-surface compact:grid-cols-1 ${className}`}>{children}</div>;
}

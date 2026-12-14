import type { HTMLAttributes, ReactNode } from "react";

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function EmptyState({
  children,
  className = "",
  ...props
}: EmptyStateProps) {
  return (
    <div className={`ui-empty ${className}`} {...props}>
      {children}
    </div>
  );
}

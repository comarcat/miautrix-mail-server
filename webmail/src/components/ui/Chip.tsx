import type { HTMLAttributes, ReactNode } from "react";

export interface ContentProps extends HTMLAttributes<HTMLSpanElement> {
  children: ReactNode;
}

export function Chip({ children, className = "", ...props }: ContentProps) {
  return (
    <span className={`ui-chip ${className}`} {...props}>
      {children}
    </span>
  );
}

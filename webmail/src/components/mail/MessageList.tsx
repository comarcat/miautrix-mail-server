import type { CSSProperties } from "react";
import type { RegionProps } from "./types";
export interface MessageListProps extends RegionProps {
  style: CSSProperties;
}
export function MessageList({ children, style }: MessageListProps) {
  return (
    <section className="msg-list-col" aria-label="Message List" style={style}>
      {children}
    </section>
  );
}

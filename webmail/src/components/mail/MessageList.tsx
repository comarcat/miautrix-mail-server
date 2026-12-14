import type { CSSProperties } from "react";
import type { RegionProps } from "./types";
import { useI18n } from "../../i18n";
export interface MessageListProps extends RegionProps {
  style: CSSProperties;
}
export function MessageList({ children, style }: MessageListProps) {
  const { t } = useI18n();
  return (
    <section className="msg-list-col" aria-label={t("mail.messageList")} style={style}>
      {children}
    </section>
  );
}

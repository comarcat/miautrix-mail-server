import type { CSSProperties } from "react";
import type { RegionProps } from "./types";
import { useI18n } from "../../i18n";
export interface MessageListProps extends RegionProps {
  style: CSSProperties;
}
export function MessageList({ children, style }: MessageListProps) {
  const { t } = useI18n();
  return (
    <section className="flex min-h-0 min-w-0 flex-col overflow-hidden border-r border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest max-md:!w-full max-md:!flex-1" aria-label={t("mail.messageList")} style={style}>
      {children}
    </section>
  );
}

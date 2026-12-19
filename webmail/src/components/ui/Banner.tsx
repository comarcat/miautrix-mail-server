import type { HTMLAttributes, ReactNode } from "react";

export type BannerTone = "info" | "error" | "success";
export interface BannerProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  tone?: BannerTone;
}

export function Banner({
  children,
  tone = "info",
  className = "",
  ...props
}: BannerProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-center justify-between gap-gutter-md border-b border-light-outline-variant px-gutter-lg py-gutter-sm font-body text-body-md dark:border-dark-outline-variant ${tone === "error" ? "bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container" : tone === "success" ? "bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container" : "bg-light-surface-container-low text-light-on-surface dark:bg-dark-surface-container-low dark:text-dark-on-surface"} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

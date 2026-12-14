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
      className={`ui-banner ${tone} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

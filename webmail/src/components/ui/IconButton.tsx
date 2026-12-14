import type { ButtonHTMLAttributes } from "react";

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function IconButton({ className = "", ...props }: IconButtonProps) {
  return <button className={`ui-icon-button ${className}`} {...props} />;
}

import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
  icon?: ReactNode;
}

/** Status is always conveyed by text (and optionally an icon), never by color alone. */
export function Badge({ tone = "neutral", icon, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn("badge", `badge--${tone}`, className)} {...rest}>
      {icon}
      {children}
    </span>
  );
}

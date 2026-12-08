import type { HTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export interface ResponsiveContainerProps extends HTMLAttributes<HTMLDivElement> {
  size?: "narrow" | "default" | "wide";
}

export function ResponsiveContainer({ size = "default", className, ...rest }: ResponsiveContainerProps) {
  return <div className={cn("container", size !== "default" && `container--${size}`, className)} {...rest} />;
}

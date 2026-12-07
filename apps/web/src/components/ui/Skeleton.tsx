import type { CSSProperties } from "react";

export interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  className?: string;
}

/** Decorative placeholder; parents announce loading state via aria-busy / LoadingIndicator. */
export function Skeleton({ width = "100%", height = "1rem", className }: SkeletonProps) {
  const style: CSSProperties = { width, height };
  return <span className={["skeleton", className].filter(Boolean).join(" ")} style={style} aria-hidden="true" />;
}

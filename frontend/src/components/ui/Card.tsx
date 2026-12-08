import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title?: ReactNode;
  headerAction?: ReactNode;
  footer?: ReactNode;
  as?: "section" | "article" | "div";
  padded?: boolean;
}

export function Card({ title, headerAction, footer, as: Tag = "section", padded = true, className, children, ...rest }: CardProps) {
  return (
    <Tag className={cn("card", className)} {...rest}>
      {title || headerAction ? (
        <div className="card__header">
          {title ? <h2 className="card__title">{title}</h2> : <span />}
          {headerAction}
        </div>
      ) : null}
      <div className={padded ? "card__body" : undefined}>{children}</div>
      {footer ? <div className="card__footer">{footer}</div> : null}
    </Tag>
  );
}

import type { ReactNode } from "react";
import { AlertTriangle, Inbox } from "lucide-react";

interface PanelProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action, icon }: PanelProps & { icon?: ReactNode }) {
  return (
    <div className="state">
      <span className="state__icon">{icon ?? <Inbox size={32} aria-hidden="true" />}</span>
      <h3 className="state__title">{title}</h3>
      {description ? <p className="state__text">{description}</p> : null}
      {action ? <div className="state__actions">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ title, description, action }: PanelProps) {
  return (
    <div className="state state--error" role="alert">
      <span className="state__icon"><AlertTriangle size={32} aria-hidden="true" /></span>
      <h3 className="state__title">{title}</h3>
      {description ? <p className="state__text">{description}</p> : null}
      {action ? <div className="state__actions">{action}</div> : null}
    </div>
  );
}

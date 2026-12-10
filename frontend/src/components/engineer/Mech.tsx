import type { ReactNode } from "react";

/**
 * Shared structure for the mechanical (engineer) workspace pages:
 * a board header, summary strip, panels, segmented tabs, queue rows and a detail rail.
 * Colour comes from the design tokens, so the light and dark themes stay unchanged.
 */

export interface MechStat {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ReactNode;
}

export function MechHeader({
  eyebrow,
  meta,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  meta?: ReactNode;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mech-head">
      <div className="mech-head__main">
        <p className="mech-head__eyebrow">
          <span>{eyebrow}</span>
          {meta ? <span className="mech-head__meta">{meta}</span> : null}
        </p>
        <h1 className="mech-head__title">{title}</h1>
        {description ? <p className="mech-head__desc">{description}</p> : null}
      </div>
      {actions ? <div className="mech-actions">{actions}</div> : null}
    </header>
  );
}

export function MechStats({ items }: { items: MechStat[] }) {
  return (
    <div className="mech-stats">
      {items.map((item) => (
        <article className="mech-stat" key={item.label}>
          <div className="mech-stat__top">
            <span>{item.label}</span>
            {item.icon}
          </div>
          <strong className="mech-stat__value">{item.value}</strong>
          {item.note ? <span className="mech-stat__note">{item.note}</span> : null}
        </article>
      ))}
    </div>
  );
}

export function MechPanel({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className ? `mech-panel ${className}` : "mech-panel"}>
      <div className="mech-panel__head">
        <div className="mech-panel__heading">
          <h2 className="mech-panel__title">{title}</h2>
          {subtitle ? <p className="mech-panel__sub">{subtitle}</p> : null}
        </div>
        {actions}
      </div>
      <div className="mech-panel__body">{children}</div>
    </section>
  );
}

export interface MechTabItem {
  key: string;
  label: string;
  count?: number;
}

export function MechTabs({
  items,
  value,
  onChange,
  label,
}: {
  items: MechTabItem[];
  value: string;
  onChange: (key: string) => void;
  label: string;
}) {
  return (
    <div className="mech-tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          className="mech-tab"
          aria-selected={value === item.key}
          onClick={() => onChange(item.key)}
        >
          {item.label}
          {item.count == null ? null : <small>({item.count})</small>}
        </button>
      ))}
    </div>
  );
}

export function MechRow({
  active,
  onClick,
  title,
  id,
  meta,
  status,
}: {
  active?: boolean;
  onClick: () => void;
  title: ReactNode;
  id?: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
}) {
  return (
    <button type="button" className={active ? "mech-row is-active" : "mech-row"} onClick={onClick}>
      <span>
        <span className="mech-row__title">
          <span>{title}</span>
          {id ? <span className="mech-row__id">{id}</span> : null}
        </span>
        {meta ? <span className="mech-row__meta">{meta}</span> : null}
      </span>
      {status}
    </button>
  );
}

/** A two-column fact list for the detail rail. */
export function MechTiles({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="mech-tiles">
      {items.map((item) => (
        <div className="mech-tile" key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

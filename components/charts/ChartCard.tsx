import type { ReactNode } from "react";

interface ChartCardProps {
  id: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function ChartCard({ id, title, description, actions, footer, className = "", children }: ChartCardProps) {
  return (
    <section aria-labelledby={id} className={`surface flex min-w-0 flex-col gap-5 p-5 sm:p-6 ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={id} className="text-base font-semibold tracking-tight text-fg">
            {title}
          </h3>
          {description ? <p className="text-sm leading-relaxed text-fg-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
      <div className="min-w-0">{children}</div>
      {footer ? <footer className="text-xs text-fg-subtle">{footer}</footer> : null}
    </section>
  );
}

interface LegendItem {
  label: string;
  color: string;
  shape?: "dot" | "line" | "dash" | "box";
}

export function ChartLegend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-fg-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          {item.shape === "line" || item.shape === "dash" ? (
            <span
              aria-hidden="true"
              className="h-0 w-5 border-t-2"
              style={{ borderColor: item.color, borderStyle: item.shape === "dash" ? "dashed" : "solid" }}
            />
          ) : (
            <span
              aria-hidden="true"
              className={item.shape === "box" ? "size-3 rounded-[3px]" : "size-2.5 rounded-full"}
              style={{ backgroundColor: item.color }}
            />
          )}
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export const CHART_COLORS = {
  routine: "#3b9cf0",
  anomaly: "#f0605f",
  pca: "#a594f9",
  pcaMuted: "#36405e",
  grid: "rgb(148 163 184 / 0.1)",
  axis: "rgb(148 163 184 / 0.28)",
  label: "#74829a",
  surface: "#0d1526",
  truth: "#f5b544",
} as const;

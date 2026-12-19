import type { ReactNode } from "react";

interface PanelProps {
  id: string;
  title: string;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function Panel({ id, title, actions, className = "", bodyClassName = "", children }: PanelProps) {
  return (
    <section aria-labelledby={id} className={`sentinel-panel flex min-w-0 flex-col ${className}`}>
      <header className="flex items-center justify-between gap-3 border-b border-sentinel-cyan/[0.08] px-4 py-2.5">
        <h2 id={id} className="sentinel-label text-[#a9b8d4]">
          {title}
        </h2>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </header>
      <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

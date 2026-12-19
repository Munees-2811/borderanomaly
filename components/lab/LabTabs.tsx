"use client";

import { useRef, type KeyboardEvent } from "react";

export interface LabTab<T extends string> {
  id: T;
  label: string;
}

interface LabTabsProps<T extends string> {
  tabs: readonly LabTab<T>[];
  value: T;
  onChange: (value: T) => void;
  idPrefix: string;
}

/** WAI-ARIA tablist with roving focus (arrow keys, Home/End). */
export function LabTabs<T extends string>({ tabs, value, onChange, idPrefix }: LabTabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = tabs.length - 1;
    const next =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    onChange(tab.id);
    refs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label="Lab views" className="inline-flex rounded-xl border border-white/10 bg-ink-950/60 p-1">
      {tabs.map((tab, index) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[index] = node;
            }}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            suppressHydrationWarning
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              selected ? "bg-white/10 text-fg shadow-sm" : "text-fg-muted hover:text-fg"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

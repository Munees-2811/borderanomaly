"use client";

import { useEffect, useState } from "react";

/** Current time, refreshed every second (null until mounted to keep SSR markup stable). */
export function useUtcClock(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function formatUtc(date: Date, withDate = true): string {
  const iso = date.toISOString();
  return `${withDate ? `${iso.slice(0, 10)} ` : ""}${iso.slice(11, 19)} UTC`;
}

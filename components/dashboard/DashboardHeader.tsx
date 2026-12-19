"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { LogoMark } from "@/components/ui/Logo";
import type { EngineMode, EngineStatus, FeedMode } from "@/hooks/useSentinel";
import { formatUtc, useUtcClock } from "@/hooks/useUtcClock";

interface DashboardHeaderProps {
  cameraCount: number;
  variance: number | null;
  components: number | null;
  status: EngineStatus;
  engineMode: EngineMode;
  feedMode: FeedMode;
}

function Pill({ children, tone = "default" }: { children: ReactNode; tone?: "live" | "default" | "warn" }) {
  const tones = {
    live: "border-sentinel-cyan/50 bg-sentinel-cyan/[0.08] text-[#bdfbff] shadow-[0_0_18px_-6px_rgb(0_240_255/0.6)]",
    default: "border-white/10 bg-white/[0.03] text-[#c5d1e6]",
    warn: "border-sentinel-red/50 bg-sentinel-red/10 text-[#ffc2ce]",
  } as const;
  return (
    <li className={`flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-1.5 font-mono text-[0.7rem] tracking-wide ${tones[tone]}`}>
      {children}
    </li>
  );
}

export function DashboardHeader({ cameraCount, variance, components, status, engineMode, feedMode }: DashboardHeaderProps) {
  const now = useUtcClock();

  return (
    <header className="sticky top-0 z-40 border-b border-sentinel-cyan/10 bg-sentinel-bg/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[110rem] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-3 rounded-lg" aria-label="SENTINEL-PCA dashboard home">
          <LogoMark className="size-9 shrink-0" />
          <span className="whitespace-nowrap text-base font-semibold tracking-tight text-white sm:text-lg">
            SENTINEL-PCA <span className="font-normal text-[#7f8fae]">// BORDER ANALYTICS</span>
          </span>
        </Link>

        <ul className="order-3 flex w-full flex-wrap items-center gap-2 lg:order-2 lg:ml-auto lg:w-auto" aria-label="System status">
          <Pill tone={feedMode === "live" ? "live" : feedMode === "offline" ? "warn" : "default"}>
            {feedMode === "live" ? "RTSP CAMERAS" : feedMode === "offline" ? "GATEWAY OFFLINE · PED2 DEMO" : "PED2 DEMO FEEDS"}
          </Pill>
          <Pill tone={status === "error" ? "warn" : "live"}>
            <span className={`size-2 rounded-full ${status === "ready" ? "bg-sentinel-cyan motion-safe:animate-pulse" : status === "error" ? "bg-sentinel-red" : "bg-white/40"}`} />
            {status === "ready" ? "LIVE ANALYSIS" : status === "error" ? "ENGINE ERROR" : "STARTING"} · {cameraCount} CAMERAS
          </Pill>
          <Pill>
            PCA VARIANCE: <span className="text-white">{variance === null ? "—" : `${(variance * 100).toFixed(1)}%`}</span>
            {components ? <span className="text-[#7f8fae]">({components} PCs)</span> : null}
          </Pill>
          <Pill>
            MODEL: <span className="text-white">PCA + HDBSCAN</span>
          </Pill>
          <Pill>
            ENGINE: <span className="text-white">{engineMode === "remote" ? "REMOTE API" : "BROWSER"}</span>
          </Pill>
        </ul>

        <div className="order-2 ml-auto flex items-center gap-4 lg:order-3 lg:ml-0">
          <time className="hidden font-mono text-xs tabular-nums text-[#9fb0cf] xl:block" dateTime={now?.toISOString()}>
            {now ? formatUtc(now) : "—"}
          </time>
          <nav aria-label="Project pages" className="flex items-center gap-1 text-sm">
            <Link href="/overview" className="rounded-md px-2.5 py-1.5 text-[#b7c4dc] hover:bg-white/[0.06] hover:text-white">
              Overview
            </Link>
            <Link href="/overview#validation" className="hidden rounded-md px-2.5 py-1.5 text-[#b7c4dc] hover:bg-white/[0.06] hover:text-white sm:block">
              Validation
            </Link>
            <Link href="/lab" className="rounded-md px-2.5 py-1.5 text-[#b7c4dc] hover:bg-white/[0.06] hover:text-white">
              Lab
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Logo";
import { NAV_LINKS, SITE } from "@/lib/site";

export function SiteHeader() {
  const pathname = usePathname();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const onLab = pathname.startsWith("/lab");

  // The live dashboard renders its own tactical header bar.
  if (pathname === "/") return null;

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-[background-color,border-color,backdrop-filter] duration-300 ${
        scrolled || open ? "border-white/[0.07] bg-ink-900/80 backdrop-blur-xl" : "border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
        <Link href="/" className="group flex items-center gap-3 rounded-lg" aria-label={`${SITE.shortTitle} live dashboard`}>
          <LogoMark className="size-8 transition-transform duration-300 group-hover:rotate-[-6deg]" />
          <span className="flex flex-col leading-none">
            <span className="whitespace-nowrap text-[0.95rem] font-semibold tracking-tight text-fg">{SITE.shortTitle}</span>
            <span className="mt-1 font-mono text-[0.65rem] uppercase tracking-[0.16em] text-fg-subtle">
              Border analytics
            </span>
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-white/[0.04] hover:text-fg"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <span className="hidden sm:block">
            <ButtonLink href="/lab" size="sm" variant={onLab ? "secondary" : "primary"} aria-current={onLab ? "page" : undefined}>
              Analysis Lab
              <Icon name="arrowRight" className="size-4" />
            </ButtonLink>
          </span>
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-lg text-fg-muted hover:bg-white/[0.06] hover:text-fg md:hidden"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            <Icon name={open ? "close" : "menu"} />
          </button>
        </div>
      </div>

      <div id={menuId} hidden={!open} className="border-t border-white/[0.07] md:hidden">
        <nav aria-label="Mobile" className="mx-auto flex max-w-7xl flex-col gap-1 px-5 py-4">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-3 text-base text-fg-muted hover:bg-white/[0.05] hover:text-fg"
            >
              {link.label}
            </Link>
          ))}
          <ButtonLink href="/lab" className="mt-2" onClick={() => setOpen(false)}>
            Open Analysis Lab
            <Icon name="arrowRight" className="size-4" />
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}

import Link from "next/link";

import { LogoMark } from "@/components/ui/Logo";
import { NAV_LINKS, SITE } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="relative border-t border-white/[0.07] bg-ink-950">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="flex max-w-md flex-col gap-4">
          <div className="flex items-center gap-3">
            <LogoMark className="size-9" />
            <span className="text-base font-semibold tracking-tight">{SITE.shortTitle}</span>
          </div>
          <p className="text-sm leading-relaxed text-fg-muted">{SITE.title}.</p>
        </div>

        <nav aria-label="Footer" className="flex flex-col gap-3 text-sm">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">Explore</p>
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="w-fit text-fg-muted transition-colors hover:text-fg">
              {link.label}
            </Link>
          ))}
          <Link href="/lab" className="w-fit text-fg-muted transition-colors hover:text-fg">
            Analysis Lab
          </Link>
        </nav>

        <div className="flex flex-col gap-3 text-sm">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">Project</p>
          <p className="text-fg">{SITE.university}</p>
          <p className="text-fg-muted">{SITE.discipline} project</p>
        </div>
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-xs text-fg-subtle sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>
            © {new Date().getFullYear()} {SITE.university}
          </p>
          <p className="font-mono">Feature extraction · PCA · Clustering</p>
        </div>
      </div>
    </footer>
  );
}

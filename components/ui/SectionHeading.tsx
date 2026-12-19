import type { ReactNode } from "react";

interface SectionHeadingProps {
  id?: string;
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
}

export function SectionHeading({ id, eyebrow, title, description, align = "left" }: SectionHeadingProps) {
  const alignment = align === "center" ? "mx-auto text-center items-center" : "items-start";
  return (
    <div className={`flex max-w-3xl flex-col gap-4 ${alignment}`}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="text-balance text-3xl font-semibold tracking-tight text-fg sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
        {title}
      </h2>
      {description ? <p className="text-pretty text-base leading-relaxed text-fg-muted sm:text-lg">{description}</p> : null}
    </div>
  );
}

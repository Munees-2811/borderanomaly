import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "lg" | "sm";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-200 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-gradient-to-b from-signal-400 to-signal-600 text-ink-950 shadow-[0_0_0_1px_rgb(79_224_245/0.4),0_10px_30px_-10px_rgb(34_200_229/0.6)] hover:from-signal-300 hover:to-signal-500",
  secondary:
    "border border-white/10 bg-white/[0.04] text-fg hover:border-white/20 hover:bg-white/[0.08] backdrop-blur",
  ghost: "text-fg-muted hover:text-fg hover:bg-white/[0.05]",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-[0.95rem]",
};

interface StyleProps {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

export function buttonClasses({ variant = "primary", size = "md", className = "" }: Omit<StyleProps, "children">) {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`.trim();
}

export function Button({
  variant,
  size,
  className,
  children,
  type = "button",
  ...rest
}: StyleProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} suppressHydrationWarning className={buttonClasses({ variant, size, className })} {...rest}>
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  children,
  ...rest
}: StyleProps & Omit<ComponentProps<typeof Link>, "className" | "children">) {
  return (
    <Link className={buttonClasses({ variant, size, className })} {...rest}>
      {children}
    </Link>
  );
}

"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

/** Toggle chip (aria-pressed). 44px tall to meet the touch-target rule. */
export function Chip({
  pressed,
  onClick,
  asLink,
  tone = "primary",
  children,
  className,
  ...rest
}: {
  pressed: boolean;
  onClick?: () => void;
  /** Renders a link instead (filters kept in the URL); `pressed` marks the current one. */
  asLink?: string;
  tone?: "primary" | "bad";
  children: React.ReactNode;
  className?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
  const look = cn(
    "inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-spring)] hover:border-primary/60 active:scale-95",
    pressed && tone === "primary" && "border-primary bg-accent font-semibold text-accent-foreground",
    pressed && tone === "bad" && "border-bad bg-bad-soft font-semibold text-bad",
    className,
  );
  if (asLink)
    return (
      <Link href={asLink} aria-current={pressed ? "page" : undefined} className={look}>
        {children}
      </Link>
    );
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={look} {...rest}>
      {children}
    </button>
  );
}

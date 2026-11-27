"use client";

import { cn } from "@/lib/utils";

/** Toggle chip (aria-pressed). 44px tall to meet the touch-target rule. */
export function Chip({
  pressed,
  onClick,
  tone = "primary",
  children,
  className,
  ...rest
}: {
  pressed: boolean;
  onClick: () => void;
  tone?: "primary" | "bad";
  children: React.ReactNode;
  className?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm transition-colors hover:border-primary/60",
        pressed && tone === "primary" && "border-primary bg-accent font-semibold text-accent-foreground",
        pressed && tone === "bad" && "border-bad bg-bad-soft font-semibold text-bad",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

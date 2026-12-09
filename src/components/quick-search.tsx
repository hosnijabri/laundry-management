"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, Search } from "lucide-react";
import { Ltr, Pill, statusTone } from "@/components/bits";
import { fmtDate } from "@/lib/format";

type Hit = { id: string; orderNumber: number; status: string; dueAt: string; customer: { name: string }; _count: { items: number } };

/**
 * Header search over /api/search (order number, garment code, paper ticket, phone). Ctrl/⌘+K focuses it.
 * One match opens straight away; several show a list under the box.
 */
export function QuickSearch({ workshop }: { workshop: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const hrefFor = (id: string, itemId?: string) => (workshop ? `/workshop/${id}${itemId ? `?item=${itemId}` : ""}` : `/orders/${id}`);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`);
      const res = (await r.json()) as { kind: string; itemId?: string; orders?: Hit[] };
      const orders = res.orders ?? [];
      if (orders.length === 1 && res.kind !== "phone") {
        router.push(hrefFor(orders[0].id, res.itemId));
        setQ("");
        setHits(null);
      } else setHits(orders);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative w-full max-w-sm">
      <form onSubmit={run} role="search">
        <label htmlFor="quick-search" className="sr-only">
          {t("shell.quickSearch")}
        </label>
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          ref={ref}
          id="quick-search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setHits(null);
          }}
          onKeyDown={(e) => e.key === "Escape" && setHits(null)}
          placeholder={t("shell.searchPlaceholder")}
          autoComplete="off"
          className="h-11 w-full rounded-xl border bg-muted/60 ps-9 pe-14 text-sm transition-[background-color,box-shadow] outline-none placeholder:text-muted-foreground focus:bg-card focus:ring-3 focus:ring-ring/30"
        />
        <span className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2">
          {busy ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />
          ) : (
            <kbd dir="ltr" className="rounded-md border bg-card px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
              Ctrl K
            </kbd>
          )}
        </span>
      </form>
      {hits ? (
        <div className="pop absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border bg-popover shadow-xl" role="region" aria-live="polite">
          {hits.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">{t("search.none")}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto p-1">
              {hits.map((h) => (
                <li key={h.id}>
                  <Link
                    href={hrefFor(h.id)}
                    onClick={() => setHits(null)}
                    className="flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 hover:bg-muted"
                  >
                    <Ltr className="text-lg font-bold">{h.orderNumber}</Ltr>
                    <span className="me-auto min-w-0">
                      <span className="block truncate text-sm font-semibold">{h.customer.name}</span>
                      <span className="text-xs text-muted-foreground">{fmtDate(h.dueAt, locale)}</span>
                    </span>
                    <Pill tone={statusTone(h.status)}>{t(`status.${h.status}`)}</Pill>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

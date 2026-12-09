"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Ltr, Pill, statusTone } from "@/components/bits";
import { fmtDate } from "@/lib/format";
import { CameraScan } from "@/components/camera-scan";

type Hit = {
  id: string;
  orderNumber: number;
  status: string;
  dueAt: string;
  rackSlot: string | null;
  express: boolean;
  customer: { name: string };
  _count: { items: number };
};
type Result = { kind: string; code?: string; itemId?: string; orders: Hit[] };

/** Big numeric search (rule 11). Opens the order directly when there is exactly one match. */
export function OrderSearch({ target }: { target: "reception" | "workshop" }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [q, setQ] = useState("");
  const hrefFor = (id: string, itemId?: string) =>
    target === "workshop" ? `/workshop/${id}${itemId ? `?item=${itemId}` : ""}` : `/orders/${id}`;

  const search = useMutation({
    mutationFn: async (query: string) => {
      const r = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      if (!r.ok) throw new Error("search failed");
      return (await r.json()) as Result;
    },
    onSuccess: (res) => {
      if (res.orders.length === 1 && res.kind !== "phone") router.push(hrefFor(res.orders[0].id, res.itemId));
    },
  });

  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) search.mutate(q.trim());
        }}
      >
        <label htmlFor={`search-${target}`} className="sr-only">
          {t("search.label")}
        </label>
        <Input
          id={`search-${target}`}
          inputMode="numeric"
          autoComplete="off"
          dir="ltr"
          placeholder={target === "workshop" ? "1001 / 1001-03" : "1001 / 20 000 001"}
          className="h-14 flex-1 text-center text-2xl tnum"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <CameraScan
          onCode={(code) => {
            setQ(code);
            search.mutate(code);
          }}
        />
        <Button type="submit" className="h-14 px-5 text-base" disabled={search.isPending}>
          <Search /> {t("search.open")}
        </Button>
      </form>
      <p className="mt-2 text-sm text-muted-foreground">{target === "workshop" ? t("search.hintWorkshop") : t("search.hintReception")}</p>
      {search.data && (search.data.orders.length !== 1 || search.data.kind === "phone") ? (
        search.data.orders.length === 0 ? (
          <p className="mt-3 text-sm font-medium">{t("search.none")}</p>
        ) : (
          <ul className="mt-3 grid gap-2">
            {search.data.orders.map((o) => (
              <li key={o.id}>
                <Link
                  href={hrefFor(o.id)}
                  className="flex min-h-14 flex-wrap items-center gap-3 rounded-xl border bg-card px-3 py-2 hover:border-primary"
                >
                  <Ltr className="text-xl font-bold">{o.orderNumber}</Ltr>
                  <span className="me-auto">
                    {o.customer.name} · {t("ticket.items", { count: o._count.items })} · {fmtDate(o.dueAt, locale)}
                  </span>
                  <Pill tone={statusTone(o.status)}>{t(`status.${o.status}`)}</Pill>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {search.isError ? <p className="mt-3 text-sm text-bad">{t("errors.server_error")}</p> : null}
    </div>
  );
}

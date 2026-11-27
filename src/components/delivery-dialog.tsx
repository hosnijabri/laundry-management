"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Ltr } from "@/components/bits";
import { money } from "@/lib/format";
import { requestDelivery } from "@/actions/deliveries";

type Cust = { id: string; name: string; phone: string; address: string };

/** Ask for a pickup, or for a ready order to be brought back. Without `customer` it searches for one. */
export function DeliveryDialog({
  kind,
  customer,
  orderId,
  fee,
  today,
  trigger,
}: {
  kind: "PICKUP" | "RETURN";
  customer?: Cust;
  orderId?: string;
  fee: string;
  today: string;
  trigger: React.ReactNode;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Cust | undefined>(customer);
  const [q, setQ] = useState("");
  const [result, setResult] = useState<{ q: string; rows: Cust[] }>({ q: "", rows: [] });
  const [address, setAddress] = useState(customer?.address ?? "");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (picked || q.trim().length < 2) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/customers?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((d) => setResult({ q, rows: d.customers ?? [] }))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q, picked]);

  const found = !picked && result.q === q ? result.rows : [];

  async function submit() {
    if (!picked) return;
    setBusy(true);
    const res = await requestDelivery({ kind, customerId: picked.id, orderId, address, date, note });
    setBusy(false);
    if (!res.ok) return void toast.error(t(`errors.${res.error}`));
    toast.success(t("deliveries.requested"));
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{kind === "PICKUP" ? t("deliveries.newPickup") : t("deliveries.newReturn")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          {picked ? (
            <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2">
              <strong>{picked.name}</strong> <Ltr className="text-muted-foreground">{picked.phone}</Ltr>
              {!customer ? (
                <Button type="button" variant="ghost" size="sm" className="ms-auto" onClick={() => { setPicked(undefined); setAddress(""); }}>
                  {t("common.change")}
                </Button>
              ) : null}
            </p>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor="d-q">{t("deliveries.findCustomer")}</Label>
              <Input id="d-q" className="h-11" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
              <ul className="grid gap-1">
                {found.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 text-start hover:bg-muted"
                      onClick={() => { setPicked(c); setAddress(c.address); }}
                    >
                      <strong>{c.name}</strong> <Ltr className="text-muted-foreground">{c.phone}</Ltr>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="d-addr">{t("deliveries.address")}</Label>
            <Input id="d-addr" dir="auto" className="h-11" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="d-date">{t("deliveries.date")}</Label>
            <Input id="d-date" type="date" dir="ltr" className="h-11" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="d-note">{t("deliveries.note")}</Label>
            <Input id="d-note" className="h-11" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {Number(fee) > 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("deliveries.feeInfo", { fee: money(fee) })}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button className="h-11" disabled={busy || !picked || address.trim().length < 5 || !date} onClick={submit}>
            {t("deliveries.request")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

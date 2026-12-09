"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, ArrowLeft, ArrowRight, History, RotateCcw, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Callout, Ltr, Pill, Section, Swatch, stageTone } from "@/components/bits";
import { Steam } from "@/components/motion/steam";
import { Chip } from "@/components/chip";
import { GarmentIcon } from "@/components/garment-icon";
import { WhatsAppLink } from "@/components/order-actions";
import { useStation } from "@/components/station";
import { addNote, markReady, moveItems, reportIssue, resolveIssue, undoMoves } from "@/actions/workshop";
import { celebrate, tap } from "@/lib/feedback";
import { canMarkReady, nextStage, normalizeRackSlot, prevStage, type Stage } from "@/lib/rules";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export type WorkbenchItem = {
  id: string;
  code: string;
  name: string;
  icon: string;
  workshop: string;
  /** False when the item belongs to another workshop than the signed-in worker's: shown read-only. */
  mine: boolean;
  colour: string;
  serviceName: string;
  route: Stage[];
  stage: Stage;
  onHold: boolean;
  conditions: string[];
  instructions: string[];
  note: string | null;
  openIssue: { id: string; type: string; note: string; by: string; at: string } | null;
};
export type WorkbenchOrder = {
  id: string;
  orderNumber: number;
  customer: string;
  dueAt: string;
  express: boolean;
  late: boolean;
  readyAt: string | null;
  collectedAt: string | null;
  rackSlot: string | null;
  items: WorkbenchItem[];
  notes: { id: string; body: string; at: string; by: string; itemId: string | null }[];
  history: { id: string; code: string; from: string; to: string; by: string; at: string; undone: boolean }[];
};

const ISSUE_TYPES = ["DAMAGE", "STAIN_REMAINS", "MISSING", "OTHER"] as const;

export function Workbench({
  order,
  highlight,
  canResolve,
  canRevert,
  canRefund,
  readyLink,
}: {
  order: WorkbenchOrder;
  highlight: string | null;
  canResolve: boolean;
  canRevert: boolean;
  canRefund: boolean;
  readyLink: string | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const station = useStation();
  const [pending, start] = useTransition();
  const [issueFor, setIssueFor] = useState<WorkbenchItem | null>(null);
  const [resolveFor, setResolveFor] = useState<WorkbenchItem | null>(null);
  const [readyOpen, setReadyOpen] = useState(false);
  // Garments just sent on: they slide toward the next stage while the server saves.
  const [flying, setFlying] = useState<string[]>([]);

  const finished = !!order.readyAt || !!order.collectedAt;
  const atQc = order.items.filter((i) => i.stage === "QC").length;
  const readyPossible = !finished && canMarkReady(order.items.map((i) => ({ currentStage: i.stage, onHold: i.onHold })));

  function undo(eventIds: string[]) {
    start(async () => {
      const res = await undoMoves({ eventIds });
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      toast.success(t("workshop.undone"));
      router.refresh();
    });
  }

  function move(itemIds: string[], to: Stage) {
    tap();
    setFlying(itemIds);
    start(async () => {
      const res = await moveItems({ itemIds, to, device: station === "ALL" ? undefined : station });
      setFlying([]);
      if (!res.ok) return void toast.error(t(`errors.${res.error}`));
      router.refresh();
      toast(t("workshop.moved", { count: itemIds.length, stage: t(`stages.${to}`) }), {
        duration: 10_000,
        action: { label: t("workshop.undo"), onClick: () => undo(res.data.eventIds) },
      });
    });
  }

  // Group buttons: items sharing the same current → next stage.
  const groups = new Map<string, { from: Stage; to: Stage; ids: string[] }>();
  if (!finished)
    for (const i of order.items) {
      if (i.onHold || !i.mine) continue;
      const to = nextStage(i.route, i.stage);
      if (!to || to === "READY") continue;
      const key = `${i.stage}>${to}`;
      const g = groups.get(key) ?? { from: i.stage, to, ids: [] };
      g.ids.push(i.id);
      groups.set(key, g);
    }

  const stationMismatch =
    station !== "ALL" && !finished && !order.items.some((i) => i.mine && i.stage === station && !i.onHold);
  const mixed = new Set(order.items.map((i) => i.workshop)).size > 1;
  const mineItems = order.items.filter((i) => i.mine);
  const waitingOn =
    !finished && mineItems.length && mineItems.every((i) => i.stage === "QC" && !i.onHold)
      ? [...new Set(order.items.filter((i) => !i.mine && i.stage !== "QC").map((i) => i.workshop))].join(" · ")
      : "";
  const whereNow = [...new Set(order.items.map((i) => (i.onHold ? t("stages.ON_HOLD") : t(`stages.${i.stage}`))))].join(" · ");

  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" className="h-11">
          <Link href="/workshop">
            <ArrowLeft className="rtl:rotate-180" /> {t("common.back")}
          </Link>
        </Button>
        <h1 className="me-auto text-2xl font-bold">
          <Ltr>{order.orderNumber}</Ltr> · <bdi>{order.customer}</bdi> · {t("ticket.items", { count: order.items.length })}
        </h1>
      </div>
      <div className="flex flex-wrap gap-2">
        <Pill>{t("workshop.due", { date: fmtDate(order.dueAt, locale) })}</Pill>
        {order.express ? <Pill tone="warn">{t("common.express")}</Pill> : null}
        {order.late ? (
          <span className="relative">
            <Steam />
            <Pill tone="bad">{t("common.late")}</Pill>
          </span>
        ) : null}
        <Pill tone="info">{t("workshop.progress", { n: atQc + order.items.filter((i) => i.stage === "READY" || i.stage === "COLLECTED").length, total: order.items.length })}</Pill>
        {order.readyAt ? (
          <Pill tone="good">
            {t("stages.READY")} · {t("collect.rack")} <Ltr>{order.rackSlot ?? "—"}</Ltr>
          </Pill>
        ) : null}
        {order.collectedAt ? <Pill>{t("stages.COLLECTED")}</Pill> : null}
      </div>

      {stationMismatch ? (
        <Callout tone="warn" className="flex gap-2">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <span>
            {t("workshop.stationWarning", { number: order.orderNumber, where: whereNow, station: t(`stages.${station}`) })}
          </span>
        </Callout>
      ) : null}

      {groups.size ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {[...groups.values()].map((g) => (
            <Button key={`${g.from}>${g.to}`} className="h-14 text-base whitespace-normal" disabled={pending} onClick={() => move(g.ids, g.to)}>
              {g.ids.length === order.items.length
                ? t("workshop.moveAll", { from: t(`stages.${g.from}`), to: t(`stages.${g.to}`), count: g.ids.length })
                : t("workshop.moveSome", { count: g.ids.length, from: t(`stages.${g.from}`), to: t(`stages.${g.to}`) })}
            </Button>
          ))}
        </div>
      ) : null}

      {readyPossible ? (
        <Button className="h-14 bg-good text-base text-white hover:bg-good/90 dark:text-[#06210f]" onClick={() => setReadyOpen(true)}>
          {t("workshop.readyButton")}
        </Button>
      ) : null}
      {waitingOn ? <Callout tone="info">{t("workshop.waitingOther", { workshop: waitingOn })}</Callout> : null}
      {!finished && order.items.some((i) => i.onHold) ? <Callout tone="bad">{t("workshop.holdBlocksReady")}</Callout> : null}
      {readyLink ? (
        <WhatsAppLink href={readyLink} orderId={order.id} template="ready" label={t("collect.notify")} className="attention h-14 text-base" />
      ) : null}

      <ul className="grid gap-3">
        {order.items.map((i) => {
          const next = nextStage(i.route, i.stage);
          const back = i.stage === "QC" ? prevStage(i.route, "QC") : null;
          return (
            <li
              key={i.id}
              className={cn(
                "grid gap-2 rounded-2xl border border-border/70 bg-card p-3 shadow-card",
                highlight === i.id && "ring-3 ring-primary",
                !i.mine && "bg-muted/50",
                flying.includes(i.id) && "advance",
              )}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Ltr className="text-2xl font-bold">{i.code}</Ltr>
                <GarmentIcon name={i.icon} className="size-6 text-primary" />
                <span className="font-semibold">{i.name}</span>
                {i.colour ? (
                  <span className="inline-flex items-center gap-1 text-sm">
                    <Swatch colour={i.colour} className="size-5" /> {t(`colours.${i.colour}`)}
                  </span>
                ) : null}
                <span className="text-sm text-muted-foreground">{i.serviceName}</span>
                {mixed ? <Pill tone={i.mine ? "info" : "neutral"}>{i.workshop}</Pill> : null}
                {/* Re-keyed by stage so the new stage pops in after a move. */}
                <Pill key={`${i.stage}-${i.onHold}`} tone={stageTone(i.stage, i.onHold)} className="pop ms-auto">
                  {i.onHold ? t("stages.ON_HOLD") : t(`stages.${i.stage}`)}
                </Pill>
              </div>
              {i.instructions.length ? (
                <p className="font-bold text-bad">{i.instructions.map((x) => t(`instructions.${x}`)).join(" · ")}</p>
              ) : null}
              {i.conditions.length ? (
                <p className="text-sm text-muted-foreground">
                  {t("order.intake")}: {i.conditions.map((x) => t(`conditions.${x}`)).join(" · ")}
                </p>
              ) : null}
              {i.note ? <p className="text-sm">{i.note}</p> : null}

              {i.openIssue ? (
                <Callout tone="bad" className="grid gap-2">
                  <span>
                    <strong>{t(`issues.${i.openIssue.type}`)}</strong>
                    {i.openIssue.note ? ` — ${i.openIssue.note}` : ""}{" "}
                    <span className="font-normal opacity-80">
                      ({i.openIssue.by}, {fmtDateTime(i.openIssue.at, locale)})
                    </span>
                  </span>
                  {canResolve ? (
                    <Button variant="outline" className="h-11 justify-self-start bg-card" onClick={() => setResolveFor(i)}>
                      {t("issues.resolve")}
                    </Button>
                  ) : (
                    <span className="font-normal">{t("issues.waitingOwner")}</span>
                  )}
                </Callout>
              ) : null}

              {!finished && !i.onHold && i.mine ? (
                <div className="flex flex-wrap gap-2">
                  {next && next !== "READY" ? (
                    <Button variant="outline" className="h-12" disabled={pending} onClick={() => move([i.id], next)}>
                      <ArrowRight className="rtl:rotate-180" /> {t(`stages.${next}`)}
                    </Button>
                  ) : null}
                  {back ? (
                    <Button variant="outline" className="h-12" disabled={pending} onClick={() => move([i.id], back)}>
                      <RotateCcw /> {t("workshop.qcFail", { stage: t(`stages.${back}`) })}
                    </Button>
                  ) : null}
                  <Button variant="destructive" className="h-12" onClick={() => setIssueFor(i)}>
                    <AlertTriangle /> {t("issues.report")}
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <Notes order={order} />

      <Section title={t("workshop.history")}>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
            <History className="size-4" /> {t("workshop.showHistory", { count: order.history.length })}
          </summary>
          <ul className="mt-2 divide-y text-sm">
            {order.history.map((h) => (
              <li key={h.id} className={cn("flex flex-wrap items-center gap-2 py-2", h.undone && "text-muted-foreground line-through")}>
                <Ltr className="font-semibold">{h.code}</Ltr>
                <span>
                  {t(`stages.${h.from}`)} → {t(`stages.${h.to}`)}
                </span>
                <span className="text-muted-foreground">
                  {h.by} · {fmtDateTime(h.at, locale)}
                </span>
                {canRevert && !h.undone && !order.collectedAt ? (
                  <Button variant="ghost" className="ms-auto h-11" disabled={pending} onClick={() => undo([h.id])}>
                    <Undo2 /> {t("workshop.revert")}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      </Section>

      <ReadyDialog open={readyOpen} onOpenChange={setReadyOpen} order={order} onDone={(eventIds) => {
        celebrate("ready");
        router.refresh();
        toast(t("workshop.readyDone"), {
          duration: 10_000,
          action: { label: t("workshop.undo"), onClick: () => undo(eventIds) },
        });
      }} />
      <IssueDialog item={issueFor} onClose={() => setIssueFor(null)} />
      <ResolveDialog item={resolveFor} canRefund={canRefund} onClose={() => setResolveFor(null)} />
    </div>
  );
}

function ReadyDialog({
  open,
  onOpenChange,
  order,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  order: WorkbenchOrder;
  onDone: (eventIds: string[]) => void;
}) {
  const t = useTranslations();
  const [slot, setSlot] = useState("");
  const [counted, setCounted] = useState(false);
  const [pending, start] = useTransition();
  const valid = normalizeRackSlot(slot) !== null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("workshop.readyTitle", { number: order.orderNumber })}</DialogTitle>
          <DialogDescription>{t("workshop.readyHint")}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await markReady({ orderId: order.id, rackSlot: slot, count: counted ? order.items.length : 0 });
              if (!res.ok) return void toast.error(t(`errors.${res.error}`));
              onOpenChange(false);
              onDone(res.data.eventIds);
            });
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="rack">{t("workshop.rackSlot")}</Label>
            <Input
              id="rack"
              autoFocus
              dir="ltr"
              autoCapitalize="characters"
              placeholder="B-12"
              className="h-14 text-center text-2xl font-bold tracking-wider uppercase"
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
              aria-invalid={slot !== "" && !valid}
            />
          </div>
          <label className="flex min-h-11 items-center gap-3">
            <Checkbox checked={counted} onCheckedChange={(v) => setCounted(v === true)} className="size-6" />
            <span className="font-medium">{t("workshop.countConfirm", { count: order.items.length })}</span>
          </label>
          <DialogFooter>
            <Button type="submit" className="h-14 w-full text-base" disabled={!valid || !counted || pending}>
              {t("workshop.confirmReady")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function IssueDialog({ item, onClose }: { item: WorkbenchItem | null; onClose: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const [type, setType] = useState<(typeof ISSUE_TYPES)[number]>("STAIN_REMAINS");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!item} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("issues.report")} · <Ltr>{item?.code}</Ltr>
          </DialogTitle>
          <DialogDescription>{t("issues.reportHint")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {ISSUE_TYPES.map((x) => (
            <Chip key={x} tone="bad" pressed={type === x} onClick={() => setType(x)}>
              {t(`issues.${x}`)}
            </Chip>
          ))}
        </div>
        <Label htmlFor="issue-note">{t("issues.note")}</Label>
        <Textarea id="issue-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        <DialogFooter>
          <Button
            variant="destructive"
            className="h-12 w-full"
            disabled={pending || !item}
            onClick={() =>
              start(async () => {
                const res = await reportIssue({ itemId: item!.id, type, note });
                if (!res.ok) return void toast.error(t(`errors.${res.error}`));
                toast.success(t("issues.reported"));
                setNote("");
                onClose();
                router.refresh();
              })
            }
          >
            {t("issues.putOnHold")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResolveDialog({ item, canRefund, onClose }: { item: WorkbenchItem | null; canRefund: boolean; onClose: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const [resolution, setResolution] = useState<"RETRY" | "RETURN_AS_IS" | "COMPENSATE">("RETRY");
  const [note, setNote] = useState("");
  const [refund, setRefund] = useState("");
  const [pending, start] = useTransition();
  const refundOk = refund === "" || /^\d+(\.\d{1,3})?$/.test(refund);
  return (
    <Dialog open={!!item} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("issues.resolve")} · <Ltr>{item?.code}</Ltr>
          </DialogTitle>
          <DialogDescription>{item?.openIssue ? `${t(`issues.${item.openIssue.type}`)} — ${item.openIssue.note}` : ""}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {(["RETRY", "RETURN_AS_IS", "COMPENSATE"] as const).map((r) => (
            <Chip key={r} pressed={resolution === r} onClick={() => setResolution(r)} className="justify-start rounded-xl">
              <span className="text-start">
                <span className="block font-semibold">{t(`issues.res.${r}`)}</span>
                <span className="block text-xs font-normal text-muted-foreground">{t(`issues.resHint.${r}`)}</span>
              </span>
            </Chip>
          ))}
        </div>
        <Label htmlFor="res-note">{t("issues.note")}</Label>
        <Textarea id="res-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        {resolution === "COMPENSATE" && canRefund ? (
          <div className="grid gap-2">
            <Label htmlFor="refund">{t("issues.refund")}</Label>
            <Input id="refund" inputMode="decimal" dir="ltr" className="h-11 w-36 tnum" value={refund} onChange={(e) => setRefund(e.target.value.replace(/[^\d.]/g, ""))} />
          </div>
        ) : null}
        <DialogFooter>
          <Button
            className="h-12 w-full"
            disabled={pending || !item?.openIssue || !refundOk || (resolution === "COMPENSATE" && !note.trim())}
            onClick={() =>
              start(async () => {
                const res = await resolveIssue({
                  issueId: item!.openIssue!.id,
                  resolution,
                  note: note || undefined,
                  refund: resolution === "COMPENSATE" && refund ? refund : undefined,
                });
                if (!res.ok) return void toast.error(t(`errors.${res.error}`));
                toast.success(t("issues.resolved"));
                setNote("");
                setRefund("");
                onClose();
                router.refresh();
              })
            }
          >
            {t("issues.confirmResolve")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Notes({ order }: { order: WorkbenchOrder }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  return (
    <Section title={t("workshop.notes")}>
      {order.notes.length ? (
        <ul className="mb-3 grid gap-2 text-sm">
          {order.notes.map((n) => (
            <li key={n.id} className="rounded-lg bg-muted px-3 py-2">
              <strong>{n.by}</strong> <span className="text-muted-foreground">{fmtDateTime(n.at, locale)}</span>
              {n.itemId ? (
                <>
                  {" "}· <Ltr>{order.items.find((i) => i.id === n.itemId)?.code}</Ltr>
                </>
              ) : null}
              <p>{n.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-muted-foreground">{t("workshop.noNotes")}</p>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) return;
          start(async () => {
            const res = await addNote({ orderId: order.id, body });
            if (!res.ok) return void toast.error(t(`errors.${res.error}`));
            setBody("");
            router.refresh();
          });
        }}
      >
        <label htmlFor="note" className="sr-only">
          {t("workshop.addNote")}
        </label>
        <Input id="note" className="h-11 flex-1" placeholder={t("workshop.notePlaceholder")} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} />
        <Button type="submit" variant="outline" className="h-11" disabled={pending || !body.trim()}>
          {t("workshop.addNote")}
        </Button>
      </form>
    </Section>
  );
}

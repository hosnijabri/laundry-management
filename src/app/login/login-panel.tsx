"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useState,
  useTransition,
} from "react";
import { useTranslations } from "next-intl";
import { Delete, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Callout } from "@/components/bits";
import { loginWithPassword, loginWithPin } from "@/actions/auth";
import { Porthole } from "@/components/motion/porthole";
import { tap } from "@/lib/feedback";

/** Login progress shown in the porthole: digits typed (0-4) and whether sign-in is running. */
type Load = (digits: number, busy: boolean) => void;

type Staff = { id: string; name: string; role: string; roleLabel: string };

export function LoginPanel({
  staff,
  locked,
  trusted,
}: {
  staff: Staff[];
  locked: boolean;
  trusted: boolean;
}) {
  const t = useTranslations();
  const [load, setLoad] = useState({ digits: 0, busy: false });
  const onLoad: Load = useCallback(
    (digits, busy) =>
      setLoad((l) =>
        l.digits === digits && l.busy === busy ? l : { digits, busy },
      ),
    [],
  );
  return (
    <div className="rise relative rounded-[2rem] border border-border/70 bg-card px-4 pt-24 pb-4 shadow-card sm:px-6 sm:pb-6">
      {/* The card is the machine; the porthole sits on its top edge. */}
      <div className="absolute inset-x-0 -top-20 mx-auto size-40 rounded-full bg-card p-1.5 shadow-card ring-1 ring-border/70 sm:size-44">
        <Porthole
          level={0.28 + load.digits * 0.14}
          fast={load.busy}
          opening={load.busy && load.digits === 4}
        />
      </div>
      {locked ? (
        <Callout tone="warn" className="mb-4 flex items-center gap-2">
          <Lock className="size-4" /> {t("auth.lockedIdle")}
        </Callout>
      ) : null}
      {!trusted ? (
        // A device nobody has signed in on yet: only the owner's sign-in, no staff list.
        <div className="grid gap-4">
          <PasswordLogin onLoad={onLoad} />
          <p className="text-center text-xs text-muted-foreground">
            {t("auth.newDevice")}
          </p>
        </div>
      ) : (
        <Tabs defaultValue="device">
          <TabsList className="mb-4 grid h-11 w-full grid-cols-2">
            <TabsTrigger value="device">{t("auth.deviceTab")}</TabsTrigger>
            <TabsTrigger value="owner">{t("auth.ownerTab")}</TabsTrigger>
          </TabsList>
          <TabsContent value="device">
            <PinLogin staff={staff} onLoad={onLoad} />
          </TabsContent>
          <TabsContent value="owner">
            <PasswordLogin onLoad={onLoad} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function PinLogin({ staff, onLoad }: { staff: Staff[]; onLoad: Load }) {
  const t = useTranslations();
  const [who, setWho] = useState<Staff | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => onLoad(pin.length, pending), [pin.length, pending, onLoad]);

  function submit(value: string) {
    if (!who) return;
    start(async () => {
      const res = await loginWithPin({ userId: who.id, pin: value });
      if (res?.error) {
        setError(res.error);
        setPin("");
      }
    });
  }
  function press(d: string) {
    if (pending) return;
    tap();
    setError(null);
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) submit(next);
  }

  if (!staff.length)
    return (
      <p className="text-center text-muted-foreground">{t("auth.noStaff")}</p>
    );

  if (!who)
    return (
      <div>
        <p className="mb-3 font-semibold">{t("auth.pickName")}</p>
        <div className="grid grid-cols-2 gap-2">
          {staff.map((s, i) => (
            <button
              style={{ "--i": i } as React.CSSProperties}
              key={s.id}
              type="button"
              onClick={() => setWho(s)}
              className="rise lift flex min-h-16 flex-col items-start justify-center rounded-xl border bg-card px-4 py-2 text-start hover:border-primary hover:bg-accent active:scale-[0.97]"
            >
              <span className="font-semibold">{s.name}</span>
              <span className="text-xs text-muted-foreground">
                {s.roleLabel}
              </span>
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <p className="me-auto font-semibold">
          {t("auth.pinFor", { name: who.name })}
        </p>
        <Button
          variant="ghost"
          className="h-11"
          onClick={() => {
            setWho(null);
            setPin("");
            setError(null);
          }}
        >
          {t("auth.notMe")}
        </Button>
      </div>
      <label className="sr-only" htmlFor="pin">
        {t("auth.pin")}
      </label>
      <input
        id="pin"
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        value={pin}
        maxLength={4}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 4);
          setPin(v);
          setError(null);
          if (v.length === 4) submit(v);
        }}
        className="sr-only"
      />
      <div className="mb-4 flex justify-center gap-3" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="relative size-4 rounded-full border-2 border-primary"
          >
            {i < pin.length ? (
              <span className="pop absolute inset-0.5 rounded-full bg-primary" />
            ) : null}
          </span>
        ))}
      </div>
      {error ? (
        <Callout tone="bad" className="mb-3 text-center">
          {t(`auth.errors.${error}`)}
        </Callout>
      ) : null}
      <div dir="ltr" className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Button
            key={d}
            type="button"
            variant="outline"
            className="h-16 text-2xl tnum"
            onClick={() => press(d)}
            disabled={pending}
          >
            {d}
          </Button>
        ))}
        <span />
        <Button
          type="button"
          variant="outline"
          className="h-16 text-2xl tnum"
          onClick={() => press("0")}
          disabled={pending}
        >
          0
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-16"
          aria-label={t("auth.erase")}
          onClick={() => setPin(pin.slice(0, -1))}
          disabled={pending}
        >
          <Delete className="size-6" />
        </Button>
      </div>
    </div>
  );
}

function PasswordLogin({ onLoad }: { onLoad: Load }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(loginWithPassword, undefined);
  useEffect(() => onLoad(pending ? 4 : 0, pending), [pending, onLoad]);
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="email">{t("auth.email")}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          dir="ltr"
          className="h-11"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t("auth.password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          dir="ltr"
          className="h-11"
        />
      </div>
      {state?.error ? (
        <Callout tone="bad">{t(`auth.errors.${state.error}`)}</Callout>
      ) : null}
      <Button type="submit" className="h-12 text-base" disabled={pending}>
        {t("auth.signIn")}
      </Button>
    </form>
  );
}

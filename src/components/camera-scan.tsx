"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { tap } from "@/lib/feedback";

// The browser's built-in barcode reader (Chrome on Android, Safari 17+). Not in TypeScript's DOM types yet.
type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;
const ctor = () => (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
const noop = () => () => {};

/**
 * "Scan with the camera" for garment labels and tickets. Shown only where the browser can read codes itself;
 * USB/Bluetooth scanners need nothing: they type the code into the search box like a keyboard.
 */
export function CameraScan({ onCode }: { onCode: (code: string) => void }) {
  const t = useTranslations();
  const supported = useSyncExternalStore(noop, () => Boolean(ctor()), () => false);
  const [open, setOpen] = useState(false);
  if (!supported) return null;
  return (
    <>
      <Button type="button" variant="outline" className="h-14 px-4" onClick={() => setOpen(true)} aria-label={t("scan.camera")} title={t("scan.camera")}>
        <ScanLine className="size-5" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("scan.camera")}</DialogTitle>
          </DialogHeader>
          {open ? (
            <Viewfinder
              onCode={(c) => {
                tap();
                setOpen(false);
                onCode(c);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Viewfinder({ onCode }: { onCode: (code: string) => void }) {
  const t = useTranslations();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  const done = useRef(onCode);
  useEffect(() => {
    done.current = onCode;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const Ctor = ctor()!;
    const detector = new Ctor({ formats: ["qr_code", "code_128", "code_39", "ean_13"] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (s) => {
        if (stopped) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        const look = async () => {
          if (stopped) return;
          const found = await detector.detect(v).catch(() => []);
          if (found[0]?.rawValue) return done.current(found[0].rawValue.trim());
          timer = window.setTimeout(look, 250);
        };
        void look();
      })
      .catch(() => setError(true));
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  if (error) return <p className="text-sm text-bad">{t("scan.noCamera")}</p>;
  return (
    <div className="relative overflow-hidden rounded-xl bg-black">
      <video ref={video} muted playsInline className="aspect-square w-full object-cover" />
      <span aria-hidden className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-white/80 shadow-[0_0_0_999px_rgb(0_0_0/0.35)]" />
      <p className="absolute inset-x-0 bottom-2 text-center text-sm text-white">{t("scan.aim")}</p>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Download, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & { prompt: () => Promise<void> };

/** Install button when the browser offers it (https only); otherwise a one-line how-to for the home screen. */
export function InstallApp() {
  const t = useTranslations();
  const [ev, setEv] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEv(e as InstallEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Hidden by CSS once the app is opened from the home screen, so server and browser render the same markup.
  if (installed) return null;
  return (
    <div className="[@media(display-mode:standalone)]:hidden">
      {ev ? (
        <Button variant="outline" className="h-11" onClick={() => void ev.prompt()}>
          <Download /> {t("install.button")}
        </Button>
      ) : (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("install.howTo")}
        </p>
      )}
    </div>
  );
}

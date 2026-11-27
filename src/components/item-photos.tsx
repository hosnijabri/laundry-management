"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";
import { shrinkImage, uploadPhoto } from "@/lib/photo-client";

const MAX = 4;

/** Intake photos of one garment: tap to open full size; staff can add or remove while the order is still in the shop. */
export function ItemPhotos({ itemId, photos, canEdit }: { itemId: string; photos: string[]; canEdit: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!photos.length && !canEdit) return null;

  async function add(files: File[]) {
    setBusy(true);
    for (const f of files.slice(0, MAX - photos.length)) {
      try {
        if (!(await uploadPhoto(itemId, await shrinkImage(f)))) toast.error(t("errors.photo_invalid"));
      } catch {
        toast.error(t("errors.photo_invalid"));
      }
    }
    setBusy(false);
    router.refresh();
  }
  async function remove(id: string) {
    setBusy(true);
    const res = await fetch(`/api/photos/${id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return void toast.error(t("errors.server_error"));
    router.refresh();
  }

  return (
    <div className={photos.length ? "flex w-full flex-wrap items-center gap-2" : "flex items-center"}>
      {photos.map((id) => (
        <span key={id} className="relative">
          <a href={`/api/photos/${id}`} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route, already small */}
            <img src={`/api/photos/${id}`} alt={t("photos.alt")} loading="lazy" className="size-16 rounded-lg border object-cover" />
          </a>
          {canEdit ? (
            <button
              type="button"
              disabled={busy}
              aria-label={t("common.remove")}
              className="absolute -end-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-foreground text-background"
              onClick={() => remove(id)}
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </span>
      ))}
      {canEdit && photos.length < MAX ? (
        <label
          title={t("photos.add")}
          className="grid size-9 cursor-pointer place-items-center rounded-lg border border-dashed text-muted-foreground hover:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
        >
          <Camera className="size-4" aria-hidden />
          <span className="sr-only">{t("photos.add")}</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              void add(files);
            }}
          />
        </label>
      ) : null}
    </div>
  );
}

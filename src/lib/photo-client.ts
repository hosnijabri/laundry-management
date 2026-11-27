// Browser-only helpers for intake photos: shrink to a small JPEG, then upload.

/** Longest side 1280 px, JPEG quality 0.72: about 100–200 KB, still clear enough to show a stain or a tear. */
export async function shrinkImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.72));
  if (!blob) throw new Error("photo_invalid");
  return blob;
}

/** Returns the new photo id, or null when the server refused it. */
export async function uploadPhoto(itemId: string, blob: Blob): Promise<string | null> {
  const body = new FormData();
  body.set("itemId", itemId);
  body.set("file", blob, "photo.jpg");
  const res = await fetch("/api/photos", { method: "POST", body }).catch(() => null);
  if (!res?.ok) return null;
  return ((await res.json()) as { id: string }).id;
}

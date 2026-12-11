import { PROFILE_IMAGE_MAX_BYTES } from "./model";

/** Says, for the person, why a picture can't be used. */
export class ShrinkError extends Error {}

/**
 * Crops the picture to the stored shape (centred) and scales it to the stored
 * size in the browser, so uploads stay small. The server re-encodes it anyway.
 */
export async function shrinkImage(file: File, size: { width: number; height: number }): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new ShrinkError("Choose a picture file (JPEG, PNG or WebP).");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ShrinkError("That picture couldn't be opened. Try a JPEG or PNG.");
  }
  const scale = Math.max(size.width / bitmap.width, size.height / bitmap.height);
  const cropW = size.width / scale;
  const cropH = size.height / scale;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ShrinkError("Your browser couldn't prepare the picture.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - cropW) / 2, (bitmap.height - cropH) / 2, cropW, cropH, 0, 0, size.width, size.height);
  bitmap.close();

  const encode = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  for (const quality of [0.86, 0.72, 0.55]) {
    // Browsers that can't make WebP fall back to PNG; use JPEG then.
    let blob = await encode("image/webp", quality);
    if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg", quality);
    if (blob && blob.size <= PROFILE_IMAGE_MAX_BYTES) return blob;
  }
  throw new ShrinkError("That picture is too detailed to upload. Try another one.");
}

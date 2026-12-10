"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { PROFILE_IMAGE_MAX_BYTES, PROFILE_IMAGE_SIZES, profileImageUrl, type ProfileImageKind } from "@/lib/profiles/model";
import { removeProfileImage, uploadProfileImage } from "./actions";

interface ProfileImagesProps {
  username: string;
  avatarPath: string | null;
  bannerPath: string | null;
}

const button =
  "rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-surface-2 disabled:opacity-60";

/** Profile picture and banner: preview, change and remove. Each change is saved at once. */
export function ProfileImages({ username, avatarPath, bannerPath }: ProfileImagesProps) {
  return (
    <section aria-labelledby="pictures-heading" className="max-w-2xl space-y-4">
      <h2 id="pictures-heading" className="text-lg font-semibold">
        Pictures
      </h2>
      <ImageField
        kind="banner"
        label="Banner"
        hint="Shown across the top of your profile. Wide pictures work best (3 : 1)."
        path={bannerPath}
        preview={(src) => (
          <div className="aspect-[3/1] w-full overflow-hidden rounded-xl border border-border bg-gradient-to-br from-surface-2 via-surface to-amber-950/40">
            {src && <Image src={src} alt="" width={1500} height={500} unoptimized className="h-full w-full object-cover" />}
          </div>
        )}
      />
      <ImageField
        kind="avatar"
        label="Profile picture"
        hint="Square pictures work best; it's shown in a circle."
        path={avatarPath}
        preview={(src) => (
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-accent to-amber-600 text-3xl font-semibold uppercase text-accent-contrast">
            {src ? <Image src={src} alt="" width={512} height={512} unoptimized className="h-full w-full object-cover" /> : username[0]}
          </div>
        )}
        inline
      />
    </section>
  );
}

function ImageField({
  kind,
  label,
  hint,
  path,
  preview,
  inline = false,
}: {
  kind: ProfileImageKind;
  label: string;
  hint: string;
  path: string | null;
  preview: (src: string | null) => React.ReactNode;
  inline?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  // A local preview while the upload runs.
  const [localSrc, setLocalSrc] = useState<string | null>(null);
  const src = localSrc ?? profileImageUrl(path);

  function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    startTransition(async () => {
      setStatus("Uploading…");
      try {
        const blob = await shrink(file, PROFILE_IMAGE_SIZES[kind]);
        const url = URL.createObjectURL(blob);
        setLocalSrc(url);
        const form = new FormData();
        form.set("kind", kind);
        form.set("file", new File([blob], `${kind}.${blob.type === "image/webp" ? "webp" : "jpg"}`, { type: blob.type }));
        const result = await uploadProfileImage(form);
        setLocalSrc(null);
        URL.revokeObjectURL(url);
        if (result.ok) setStatus(`${label} saved.`);
        else {
          setStatus("");
          setError(result.error);
        }
      } catch (e) {
        setLocalSrc(null);
        setStatus("");
        setError(e instanceof ShrinkError ? e.message : "That upload didn't work. Try again.");
      }
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await removeProfileImage(kind);
      if (result.ok) setStatus(`${label} removed.`);
      else setError(result.error);
    });
  }

  const controls = (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-medium">{label}</h3>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => pick(e.target.files?.[0])}
        />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={pending} className={button}>
          {pending && status === "Uploading…" ? "Uploading…" : path ? `Change ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
        </button>
        {path && (
          <button type="button" onClick={remove} disabled={pending} className={`${button} text-muted hover:text-foreground`}>
            Remove
          </button>
        )}
      </div>
      <p role="status" className="sr-only">
        {status}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );

  return inline ? (
    <div className="flex flex-wrap items-center gap-4">
      {preview(src)}
      {controls}
    </div>
  ) : (
    <div className="space-y-3">
      {preview(src)}
      {controls}
    </div>
  );
}

class ShrinkError extends Error {}

/**
 * Crops the picture to the stored shape (centred) and scales it to the stored
 * size in the browser, so uploads stay small. The server re-encodes it anyway.
 */
async function shrink(file: File, size: { width: number; height: number }): Promise<Blob> {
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

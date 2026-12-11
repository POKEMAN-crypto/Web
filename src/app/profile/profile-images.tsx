"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { PROFILE_IMAGE_SIZES, profileImageUrl, type ProfileImageKind } from "@/lib/profiles/model";
import { ShrinkError, shrinkImage } from "@/lib/profiles/shrink-image";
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
        const blob = await shrinkImage(file, PROFILE_IMAGE_SIZES[kind]);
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

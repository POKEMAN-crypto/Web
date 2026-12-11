"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef, useState } from "react";
import { FormError, authButton, authInput } from "@/components/auth/fields";
import { DISPLAY_NAME_MAX, PROFILE_IMAGE_SIZES, USERNAME_MAX, usernameProblem } from "@/lib/profiles/model";
import { ShrinkError, shrinkImage } from "@/lib/profiles/shrink-image";
import { createProfile, type WelcomeState } from "./actions";

export function WelcomeForm({ next }: { next: string }) {
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [state, action, pending] = useActionState<WelcomeState, FormData>(
    async (prev, formData) => {
      if (picture) formData.set("file", new File([picture.blob], "avatar", { type: picture.blob.type }));
      return createProfile(prev, formData);
    },
    { field: null, error: null },
  );
  const [username, setUsername] = useState("");
  const [nickname, setNickname] = useState("");
  const [pictureError, setPictureError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const url = picture?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [picture]);

  async function pick(chosen: File | undefined) {
    if (!chosen) return;
    setPictureError(null);
    try {
      const blob = await shrinkImage(chosen, PROFILE_IMAGE_SIZES.avatar);
      setPicture({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setPictureError(e instanceof ShrinkError ? e.message : "That picture couldn't be opened. Try another.");
    }
  }

  const errorFor = (field: WelcomeState["field"]) => (state.field === field && !pending ? state.error : null);
  // Only once there's enough typed to judge.
  const typing = username.length >= 3 ? usernameProblem(username) : null;
  const usernameError = typing ?? errorFor("username");
  const nicknameError = errorFor("nickname");
  const pictureProblem = pictureError ?? errorFor("picture");
  const shownName = nickname.trim() || "Your nickname";

  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="next" value={next} />

      <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-5 py-6 text-center">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }} />
        <button
          type="button"
          onClick={() => file.current?.click()}
          aria-label={picture ? "Change profile picture" : "Add a profile picture"}
          className="group relative h-28 w-28 rounded-full"
        >
          <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-accent to-amber-600 text-4xl font-semibold uppercase text-accent-contrast">
            {picture ? (
              <Image src={picture.url} alt="" width={512} height={512} unoptimized className="h-full w-full object-cover" />
            ) : (
              (nickname.trim()[0] ?? username.replace(/^@/, "")[0] ?? "?")
            )}
          </span>
          <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 grid h-9 w-9 place-items-center rounded-full border-4 border-surface bg-surface-2 transition-colors group-hover:bg-accent group-hover:text-accent-contrast">
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M3 6.5h3L7.5 4h5L14 6.5h3v9H3z" />
              <circle cx="10" cy="10.8" r="2.6" />
            </svg>
          </span>
        </button>
        <div className="min-w-0 max-w-full">
          <p className={`truncate text-lg font-semibold ${nickname.trim() ? "" : "text-muted"}`}>{shownName}</p>
          <p className="truncate text-sm text-muted">@{username.trim().replace(/^@/, "").toLowerCase() || "username"}</p>
        </div>
        <p className="text-xs text-muted">
          A picture is optional.
          {picture && (
            <>
              {" "}
              <button type="button" onClick={() => setPicture(null)} className="text-foreground underline underline-offset-2">
                Remove it
              </button>
            </>
          )}
        </p>
        {pictureProblem && (
          <p role="alert" className="text-sm text-danger">
            {pictureProblem}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="username" className="block text-sm font-medium">
          Username
        </label>
        <div className="flex h-12 items-center rounded-lg border border-border bg-surface focus-within:border-focus">
          <span aria-hidden="true" className="pl-4 text-muted">
            @
          </span>
          <input
            id="username"
            name="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/^@/, ""))}
            maxLength={USERNAME_MAX}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="username-help"
            aria-invalid={usernameError ? true : undefined}
            className="h-full min-w-0 flex-1 bg-transparent pl-0.5 pr-4 text-base focus:outline-none"
          />
        </div>
        <p id="username-help" role={usernameError ? "alert" : undefined} className={usernameError ? "text-sm text-danger" : "text-xs text-muted"}>
          {usernameError ?? "Yours alone: how others find and mention you. Letters, numbers and underscores."}
        </p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="nickname" className="block text-sm font-medium">
          Nickname
        </label>
        <input
          id="nickname"
          name="nickname"
          required
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="nickname"
          aria-describedby="nickname-help"
          aria-invalid={nicknameError ? true : undefined}
          className={authInput}
        />
        <p id="nickname-help" role={nicknameError ? "alert" : undefined} className={nicknameError ? "text-sm text-danger" : "text-xs text-muted"}>
          {nicknameError ?? "The name shown on your profile. Anything you like."}
        </p>
      </div>

      <FormError error={state.field === null && !pending ? state.error : null} />
      <button type="submit" disabled={pending} className={authButton}>
        {pending ? "Setting up…" : "Start collecting"}
      </button>
      {state.field === "picture" && picture && !pending && (
        <button type="button" onClick={() => setPicture(null)} className="w-full py-2 text-sm text-muted hover:text-foreground">
          Leave the picture out
        </button>
      )}
      <p className="text-center text-xs text-muted">You can change all of this later. Your email is never shown to anyone.</p>
    </form>
  );
}

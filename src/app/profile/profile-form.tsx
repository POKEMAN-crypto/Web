"use client";

import { useActionState, useState } from "react";
import { COUNTRIES } from "@/lib/profiles/countries";
import { BIO_MAX, DISPLAY_NAME_MAX, USERNAME_MAX } from "@/lib/profiles/model";
import { saveProfile, type ProfileFormState } from "./actions";

interface ProfileFormProps {
  username: string;
  displayName: string;
  bio: string;
  country: string;
  next: string;
  isNew: boolean;
}

const input =
  "h-11 w-full rounded-lg border border-border bg-background px-3 text-base focus:border-focus focus:outline-none";

export function ProfileForm({ username, displayName, bio, country, next, isNew }: ProfileFormProps) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(saveProfile, { error: null });
  const values = state.values ?? { username, displayName, bio, country };
  const [bioLength, setBioLength] = useState([...values.bio].length);

  return (
    <form action={action} className="max-w-md space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="space-y-1.5">
        <label htmlFor="username" className="block text-sm font-medium">
          Username
        </label>
        <div className="flex h-11 items-center rounded-lg border border-border bg-background focus-within:border-focus">
          <span aria-hidden="true" className="pl-3 text-muted">
            @
          </span>
          <input
            id="username"
            name="username"
            required
            defaultValue={values.username}
            key={values.username}
            maxLength={USERNAME_MAX + 1}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="username-help"
            aria-invalid={state.error ? true : undefined}
            className="h-full min-w-0 flex-1 bg-transparent pr-3 pl-0.5 text-base focus:outline-none"
          />
        </div>
        <p id="username-help" className="text-xs text-muted">
          3–20 letters, numbers or underscores. Your profile will be at /u/username.
        </p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="display_name" className="block text-sm font-medium">
          Display name <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id="display_name"
          name="display_name"
          defaultValue={values.displayName}
          key={values.displayName}
          maxLength={DISPLAY_NAME_MAX}
          className={input}
        />
      </div>
      {!isNew && (
        <>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="bio" className="block text-sm font-medium">
                Bio <span className="font-normal text-muted">(optional)</span>
              </label>
              <span id="bio-count" aria-live="polite" className={`text-xs tabular-nums ${bioLength > BIO_MAX ? "text-danger" : "text-muted"}`}>
                {bioLength}/{BIO_MAX}
              </span>
            </div>
            <textarea
              id="bio"
              name="bio"
              rows={4}
              defaultValue={values.bio}
              key={values.bio}
              onChange={(e) => setBioLength([...e.target.value].length)}
              aria-describedby="bio-count"
              placeholder="What you collect, what you're hunting for…"
              className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-base focus:border-focus focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="country" className="block text-sm font-medium">
              Country <span className="font-normal text-muted">(optional)</span>
            </label>
            <select id="country" name="country" defaultValue={values.country} key={values.country} className={input}>
              <option value="">Don’t show a country</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted">Shown with its flag on your profile.</p>
          </div>
        </>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Saving…" : isNew ? "Create profile" : "Save"}
      </button>
      <p className="text-xs text-muted">
        Everything on your profile is public. Your email is never shown to anyone.
      </p>
    </form>
  );
}

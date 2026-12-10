import Image from "next/image";
import { profileImageUrl, type PublicProfile } from "@/lib/profiles/model";

type AvatarProfile = Pick<PublicProfile, "username" | "avatar_path">;

/**
 * Someone's profile picture, or the first letter of their username on the
 * accent gradient when they haven't added one. Decorative: the name is always
 * shown next to it.
 */
export function Avatar({ profile, className = "h-10 w-10 text-base" }: { profile: AvatarProfile | null; className?: string }) {
  const src = profileImageUrl(profile?.avatar_path);
  const base = `inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`;
  if (src) {
    // Stored at 512 px already, so Next's optimizer is bypassed.
    return <Image src={src} alt="" width={512} height={512} unoptimized className={`${base} object-cover`} />;
  }
  return (
    <span aria-hidden="true" className={`${base} bg-gradient-to-br from-accent to-amber-600 font-semibold uppercase text-accent-contrast`}>
      {profile?.username[0] ?? "?"}
    </span>
  );
}

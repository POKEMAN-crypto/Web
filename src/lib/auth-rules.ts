// Rules for emails and passwords, shared by forms and server actions.

export const PASSWORD_MIN = 8;
/** bcrypt, which stores passwords, ignores anything past 72 bytes. */
export const PASSWORD_MAX_BYTES = 72;

// Deliberately simple: the real check is the email arriving.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

/** Why a new password can't be used; null when it's fine. */
export function passwordProblem(password: string): string | null {
  if ([...password].length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return "That password is too long.";
  return null;
}

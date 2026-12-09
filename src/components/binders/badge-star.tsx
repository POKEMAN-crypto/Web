import type { CSSProperties } from "react";

/**
 * The Master Set Star badge: a gold, slightly domed star, like an enamel pin.
 * Sized by its container. Plain fills (no gradient ids), so copies in hidden
 * parts of the page never break each other. Decorative; callers label it.
 */
export function BadgeStar({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" style={style} className={`drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)] ${className}`}>
      <path
        d="M50 5l13.2 27.7 30.3 3.9-22.3 21 5.7 30L50 72.9 23.1 87.6l5.7-30-22.3-21 30.3-3.9Z"
        fill="#d9a92e"
        stroke="#7a5a10"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Light falling from the top left: a brighter upper half. */}
      <path d="M50 5l13.2 27.7 30.3 3.9-22.3 21L50 50 28.8 57.6l-22.3-21 30.3-3.9Z" fill="#f3d36b" />
      <path d="M50 18l8.5 17.8 19.5 2.5-14.3 13.5 3.7 19.3L50 61.6 32.6 71.1l3.7-19.3L22 38.3l19.5-2.5Z" fill="none" stroke="#fff6c8" strokeOpacity="0.55" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

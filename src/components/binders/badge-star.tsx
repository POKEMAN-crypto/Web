import type { CSSProperties } from "react";

// The flat picture of the metal star in the Badge Box (src/app/badges/models.ts).
const corner = (radius: number, i: number): string => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  return `${(50 + Math.cos(a) * radius).toFixed(2)},${(53 + Math.sin(a) * radius).toFixed(2)}`;
};
const starOf = (tip: number, notch: number) => Array.from({ length: 10 }, (_, i) => corner(i % 2 ? notch : tip, i)).join(" ");
// Each facet's gold, going clockwise from the top: light falls from the top left.
const FACETS = ["#b07c22", "#e0ad42", "#7d5312", "#b8852a", "#6d4710", "#94671d", "#efc763", "#8f621a", "#fff0b8", "#cf9a36"];
const facets = FACETS.map((fill, i) => ({ fill, points: `50,53 ${corner(i % 2 ? 17 : 36, i)} ${corner(i % 2 ? 36 : 17, i + 1)}` }));

/**
 * The Master Set Star badge: a faceted gold star in a polished gold rim.
 * Sized by its container. Plain fills (no gradient ids), so copies in hidden
 * parts of the page never break each other. Decorative; callers label it.
 */
export function BadgeStar({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" style={style} strokeLinejoin="round" className={`drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)] ${className}`}>
      <polygon points={starOf(46, 23)} fill="#b07a1f" stroke="#5c3b0a" strokeWidth="5" />
      <polygon points={starOf(46, 23)} fill="#e7b64c" stroke="#e7b64c" strokeWidth="2" />
      {/* The rim's lit side, and the dark field inside it. */}
      <polyline points={[7, 8, 9, 10, 11].map((i) => corner(i % 2 ? 23 : 46, i)).join(" ")} fill="none" stroke="#fff4c9" strokeWidth="2" strokeLinecap="round" />
      <polygon points={starOf(39, 19)} fill="#4a2b0a" stroke="#8a5c17" strokeWidth="1.5" />
      {facets.map((f) => (
        <polygon key={f.points} points={f.points} fill={f.fill} stroke={f.fill} strokeWidth="0.4" />
      ))}
    </svg>
  );
}

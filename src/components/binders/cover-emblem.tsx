import { useId } from "react";

/**
 * Debossed cover designs: simple line drawings themed on the card types,
 * inside a double ring. Original artwork (no characters or logos). Drawn in
 * currentColor on a 100 × 100 grid; .cover-etch in globals.css sets the
 * colour (a deeper tone of the cover).
 */
const DRAWINGS: Record<string, { lines: string; fill?: string }> = {
  flame: {
    fill: "M52 18C56 32 68 40 68 58c0 14-8 22-18 22s-18-8-18-19c0-10 5-16 9-22 1 7 3 11 7 13-2-12-2-24 4-34Z",
    lines: "M50 58c5 5 8 10 6 15-2 4-10 4-12 0-2-4 1-9 6-15Z",
  },
  water: {
    fill: "M50 18c10 16 20 28 20 42a20 20 0 0 1-40 0c0-14 10-26 20-42Z",
    lines: "M40 60a10 10 0 0 0 9 10",
  },
  leaf: {
    fill: "M27 73c0-28 18-46 47-46 0 29-18 46-47 46Z",
    lines: "M27 73 66 35M40 60l-5-11M40 60l11 5M50 50l-4-11M50 50l11 5M58 42l-2-8M58 42l8 2",
  },
  bolt: {
    fill: "M57 17 34 54h14l-6 29 25-39H53l7-27Z",
    lines: "",
  },
  psychic: {
    fill: "M20 50c13-17 47-17 60 0-13 17-47 17-60 0Z",
    lines: "M50 41a9 9 0 1 0 0 18 9 9 0 1 0 0-18ZM50 47a3 3 0 1 0 0 6 3 3 0 1 0 0-6ZM50 22v7M33 27l4 6M67 27l-4 6M50 78v-7",
  },
  moon: {
    fill: "M58 23a28 28 0 1 0 15 47 23 23 0 0 1-15-47Z",
    lines: "M72 26l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5ZM78 46l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z",
  },
  peaks: {
    fill: "M18 73 39 39l10 15 13-22 20 41Z",
    lines: "M33.4 48l3.1 3 3-3.5 3 3.5 2.5-3M54.3 45l3.7 3 3-3.5 3.5 3.5 3.8-3",
  },
  star: {
    fill: "M50 22l7.1 18.3 19.6 1-15.3 12.4 5.1 19L50 62.1 33.5 72.7l5.1-19-15.3-12.4 19.6-1Z",
    lines: "",
  },
};

export function CoverEmblem({ design, className = "" }: { design: string; className?: string }) {
  const id = useId();
  const drawing = DRAWINGS[design];
  if (!drawing) return null;
  const filterId = `deboss-${id}`;
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" fill="none" className={`cover-etch ${className}`}>
      <defs>
        {/*
          Pressed into the leather, lit from above: inside the impression a
          shadow falls from its top wall and its floor catches a little light
          near the bottom wall; outside it, the leather's lower lip is lit and
          the edge above it is in shade.
        */}
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
          <feComponentTransfer in="SourceAlpha" result="outside">
            <feFuncA type="table" tableValues="1 0" />
          </feComponentTransfer>
          <feOffset in="outside" dy="0.9" result="wallDown" />
          <feGaussianBlur in="wallDown" stdDeviation="0.45" result="wallDownSoft" />
          <feComposite in="wallDownSoft" in2="SourceAlpha" operator="in" result="topWall" />
          <feFlood floodColor="#000" floodOpacity="0.8" />
          <feComposite in2="topWall" operator="in" result="innerShadow" />
          <feOffset in="outside" dy="-0.6" result="wallUp" />
          <feGaussianBlur in="wallUp" stdDeviation="0.35" result="wallUpSoft" />
          <feComposite in="wallUpSoft" in2="SourceAlpha" operator="in" result="bottomWall" />
          <feFlood floodColor="#fff" floodOpacity="0.16" />
          <feComposite in2="bottomWall" operator="in" result="innerLight" />
          <feOffset in="SourceAlpha" dy="0.65" result="below" />
          <feComposite in="below" in2="SourceAlpha" operator="out" result="lipArea" />
          <feFlood floodColor="#fff" floodOpacity="0.2" />
          <feComposite in2="lipArea" operator="in" result="lip" />
          <feOffset in="SourceAlpha" dy="-0.45" result="above" />
          <feComposite in="above" in2="SourceAlpha" operator="out" result="rimArea" />
          <feFlood floodColor="#000" floodOpacity="0.4" />
          <feComposite in2="rimArea" operator="in" result="rim" />
          <feMerge>
            <feMergeNode in="rim" />
            <feMergeNode in="lip" />
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="innerShadow" />
            <feMergeNode in="innerLight" />
          </feMerge>
        </filter>
      </defs>
      <g filter={`url(#${filterId})`} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="50" cy="50" r="46.5" strokeWidth="1.6" />
        <circle cx="50" cy="50" r="42.5" strokeWidth="0.9" />
        {drawing.fill && <path d={drawing.fill} fill="currentColor" fillOpacity="0.5" />}
        {drawing.lines && <path d={drawing.lines} />}
      </g>
    </svg>
  );
}

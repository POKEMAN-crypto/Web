import type { BoxItem } from "@/lib/boxes/model";

interface RowButtonsProps {
  rows: BoxItem[][];
  /** The row in view, or null for the whole box. */
  focus: number | null;
  /** Where each row meets the table in front of the box, in pixels. */
  spots: { x: number; width: number; y: number }[];
  onFocus: (row: number | null) => void;
}

// Below this many pixels per row there is only room for "Row 1".
const ROOMY = 128;

/** "Inspect row" in front of each row; close up, "Back to box" and the rows on either side. */
export function RowButtons({ rows, focus, spots, onFocus }: RowButtonsProps) {
  const close = focus !== null;
  const layer = "absolute transition-[opacity,translate] duration-300 ease-out";
  const gone = "pointer-events-none translate-y-2 opacity-0";

  return (
    <>
      {spots.map((spot, row) => (
        <div
          key={row}
          inert={close}
          className={`${layer} flex justify-center ${close ? gone : "delay-150"}`}
          style={{ left: spot.x - spot.width / 2, width: spot.width, top: spot.y + 10 }}
        >
          <button type="button" onClick={() => onFocus(row)} aria-label={`Inspect row ${row + 1}`} className="row-button max-w-[calc(100%-4px)]">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4 shrink-0">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="m12.7 12.7 4.3 4.3M8.5 6v5M6 8.5h5" />
            </svg>
            {spot.width >= ROOMY ? `Inspect row ${row + 1}` : spot.width >= 72 ? `Row ${row + 1}` : row + 1}
          </button>
        </div>
      ))}

      <div inert={!close} className={`${layer} inset-x-0 bottom-3 flex items-center justify-center gap-2 px-2 ${close ? "delay-200" : gone}`}>
        <SideButton row={focus === null ? null : focus - 1} rows={rows} onFocus={onFocus} />
        <button type="button" onClick={() => onFocus(null)} className="row-button row-button--strong">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">
            <path d="M8 4 3 9l5 5M3.5 9H12a5 5 0 0 1 5 5v2" />
          </svg>
          Back to box
        </button>
        <SideButton row={focus === null ? null : focus + 1} rows={rows} onFocus={onFocus} right />
      </div>
    </>
  );
}

/** Goes to a neighbouring row; keeps its place when there is none, so "Back to box" stays centred. */
function SideButton({ row, rows, right = false, onFocus }: { row: number | null; rows: BoxItem[][]; right?: boolean; onFocus: (row: number) => void }) {
  if (rows.length < 2) return null;
  const there = row !== null && row >= 0 && row < rows.length;
  return (
    <button
      type="button"
      disabled={!there}
      onClick={() => there && onFocus(row)}
      aria-label={there ? `Go to row ${row + 1}` : undefined}
      aria-hidden={!there}
      className={`row-button ${there ? "" : "invisible"}`}
    >
      {!right && <span aria-hidden="true">‹</span>}
      <span>Row {there ? row + 1 : 1}</span>
      {right && <span aria-hidden="true">›</span>}
    </button>
  );
}

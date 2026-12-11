import Link from "next/link";
import { boxColor } from "@/lib/boxes/model";

/** A bulk box seen from above its front edge, filled according to how many cards it holds. */
export function BoxPicture({ color, rows, cards }: { color: string; rows: number; cards: number }) {
  const box = boxColor(color);
  // One-point perspective, like the box itself: front edge at y 118, back at 34.
  const at = (x: number, depth: number, up: number): [number, number] => {
    const s = 1 - depth * 0.42;
    return [100 + (x - 100) * s, 150 - depth * 92 - up * s];
  };
  const poly = (...points: [number, number][]) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const left = 14;
  const right = 186;
  const step = (right - left) / rows;
  const full = cards === 0 ? 0 : Math.min(1, 0.2 + cards / (rows * 100));
  const edges = ["#e6cf6a", "#d9c15a", "#c9ccd3", "#eadb8c", "#b9bec8"];

  return (
    <svg aria-hidden="true" viewBox="0 0 200 160" className="w-full">
      <ellipse cx="100" cy="151" rx="94" ry="7" fill="#000" opacity="0.5" />
      <polygon points={poly(at(left, 0, 0), at(right, 0, 0), at(right, 1, 0), at(left, 1, 0))} fill={box.inside} />
      <polygon points={poly(at(left, 0, 0), at(right, 0, 0), at(right, 1, 0), at(left, 1, 0))} fill="#000" opacity="0.5" />
      <polygon points={poly(at(left, 1, 0), at(right, 1, 0), at(right, 1, 46), at(left, 1, 46))} fill={box.inside} />
      <polygon points={poly(at(left, 0, 0), at(left, 1, 0), at(left, 1, 46), at(left, 0, 46))} fill={box.inside} />
      <polygon points={poly(at(right, 0, 0), at(right, 1, 0), at(right, 1, 46), at(right, 0, 46))} fill={box.inside} />
      {Array.from({ length: rows }, (_, r) => {
        // Rows fill to slightly different depths.
        const depth = Math.min(0.97, full * (0.8 + ((r * 37) % 20) / 50));
        const slices = Math.round(depth * 22);
        const x0 = left + r * step + 2.5;
        const x1 = left + (r + 1) * step - 2.5;
        return (
          <g key={r}>
            {Array.from({ length: slices }, (_, i) => {
              const d = ((slices - 1 - i) / 22) * 0.98;
              const front = i === slices - 1;
              const n = r * 7 + i * 3;
              const tint = !front && n % 8 === 5;
              const up = tint ? 58 : 51;
              return (
                <polygon
                  key={i}
                  points={poly(at(x0, d, 0), at(x1, d, 0), at(x1, d, up), at(x0, d, up))}
                  fill={tint ? box.face : edges[n % edges.length]}
                  stroke="#000"
                  strokeOpacity="0.35"
                  strokeWidth="0.6"
                />
              );
            })}
          </g>
        );
      })}
      {Array.from({ length: rows + 1 }, (_, r) => {
        const x = left + r * step;
        return <polygon key={r} points={poly(at(x - 1.6, 0, 46), at(x - 1.6, 1, 46), at(x + 1.6, 1, 46), at(x + 1.6, 0, 46))} fill={box.rim} />;
      })}
      <polygon points={poly(at(left - 2, 1, 46), at(right + 2, 1, 46), at(right + 2, 1, 49), at(left - 2, 1, 49))} fill={box.rim} />
      <rect x={left - 2} y="122" width={right - left + 4} height="28" fill={box.face} stroke={box.rim} strokeWidth="1" />
      {Array.from({ length: rows + 1 }, (_, r) => (
        <rect key={r} x={left + r * step - 2} y="104" width="4" height="20" fill={box.face} />
      ))}
      <rect x="66" y="129" width="68" height="14" rx="1.5" fill="#f4f1e8" stroke="#000" strokeOpacity="0.15" strokeWidth="0.6" />
      <path d="M76 134.5h48M84 138.5h32" stroke="#26272b" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** A bulk box in a grid, linking to it. */
export function BoxTile({ id, name, color, rows, cards }: { id: string; name: string; color: string; rows: number; cards: number }) {
  return (
    <Link href={`/boxes/${id}`} className="group block rounded-lg outline-offset-4">
      <div className="transition-transform duration-200 group-hover:-translate-y-1">
        <BoxPicture color={color} rows={rows} cards={cards} />
      </div>
      <p className="mt-2 truncate text-sm font-medium">{name}</p>
      <p className="text-xs text-muted">
        {cards} {cards === 1 ? "card" : "cards"} · {rows} {rows === 1 ? "row" : "rows"}
      </p>
    </Link>
  );
}

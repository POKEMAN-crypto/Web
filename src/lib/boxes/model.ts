// Bulk box vocabulary and input validation, shared by pages, client components
// and server actions. The database enforces the same rules (bulk boxes migration).

/** Cardboard colours: outside, inside (raw kraft shows on most), and the cut rim. */
export const BOX_COLORS = [
  { code: "white", label: "White", face: "#eeece6", inside: "#b79468", rim: "#f7f5ef", ink: "#2a2a2a" },
  { code: "kraft", label: "Kraft", face: "#c39a69", inside: "#a98355", rim: "#d8b384", ink: "#3a2812" },
  { code: "black", label: "Black", face: "#23252b", inside: "#17181c", rim: "#3b3e47", ink: "#eceae4" },
  { code: "red", label: "Red", face: "#a92a24", inside: "#9d7a50", rim: "#c9463f", ink: "#fff3ef" },
  { code: "blue", label: "Blue", face: "#21488f", inside: "#9d7a50", rim: "#3a66b8", ink: "#eef3ff" },
  { code: "green", label: "Green", face: "#1f6a44", inside: "#9d7a50", rim: "#33895d", ink: "#effff5" },
  { code: "purple", label: "Purple", face: "#573691", inside: "#9d7a50", rim: "#7350b4", ink: "#f6f0ff" },
  { code: "pink", label: "Pink", face: "#c95f8e", inside: "#9d7a50", rim: "#e284ad", ink: "#3a0f22" },
] as const;
export type BoxColor = (typeof BOX_COLORS)[number];
export type BoxColorCode = BoxColor["code"];

export const DIVIDER_COLORS = [
  { code: "white", label: "White", color: "#f3f1ea", ink: "#23252b" },
  { code: "black", label: "Black", color: "#24262c", ink: "#f3f1ea" },
  { code: "red", label: "Red", color: "#c9352c", ink: "#ffffff" },
  { code: "orange", label: "Orange", color: "#ea8427", ink: "#2b1500" },
  { code: "yellow", label: "Yellow", color: "#f2c431", ink: "#2b2200" },
  { code: "green", label: "Green", color: "#2c8f55", ink: "#ffffff" },
  { code: "teal", label: "Teal", color: "#2aa5a5", ink: "#00211f" },
  { code: "blue", label: "Blue", color: "#2a62c8", ink: "#ffffff" },
  { code: "purple", label: "Purple", color: "#7a49c2", ink: "#ffffff" },
  { code: "pink", label: "Pink", color: "#ea7cab", ink: "#350c1e" },
] as const;
export type DividerColor = (typeof DIVIDER_COLORS)[number];
export type DividerColorCode = DividerColor["code"];

export const BOX_NAME_MAX = 60;
export const DIVIDER_LABEL_MAX = 24;
export const MAX_ROWS = 5;
export const DEFAULT_ROWS = 4;
export const MAX_PER_ROW = 800;
export const MAX_COPIES = 99;

export interface BoxCardItem {
  id: string;
  kind: "card";
  row: number;
  cardId: string;
  condition: string;
  variant: string;
}
export interface BoxDividerItem {
  id: string;
  kind: "divider";
  row: number;
  label: string;
  color: string;
}
/** What's in a box. In a list, each row's items run front to back. */
export type BoxItem = BoxCardItem | BoxDividerItem;

export function boxColor(code: string): BoxColor {
  return BOX_COLORS.find((c) => c.code === code) ?? BOX_COLORS[0];
}
export function dividerColor(code: string): DividerColor {
  return DIVIDER_COLORS.find((c) => c.code === code) ?? DIVIDER_COLORS[0];
}

/** The items of each row, front to back. */
export function splitRows(items: readonly BoxItem[], rowCount: number): BoxItem[][] {
  const rows: BoxItem[][] = Array.from({ length: rowCount }, () => []);
  for (const item of items) rows[item.row]?.push(item);
  return rows;
}

/** The items after putting one in front of `before` in a row, or at its back (null). */
export function moveItem(items: readonly BoxItem[], id: string, row: number, before: string | null): BoxItem[] {
  const item = items.find((i) => i.id === id);
  if (!item || before === id) return [...items];
  const rest = items.filter((i) => i.id !== id);
  const at = before === null ? -1 : rest.findIndex((i) => i.id === before);
  rest.splice(at < 0 ? rest.length : at, 0, { ...item, row });
  return rest;
}

export function parseBoxName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  return name.length >= 1 && name.length <= BOX_NAME_MAX ? name : null;
}
export function parseBoxColor(value: unknown): BoxColorCode | null {
  return BOX_COLORS.find((c) => c.code === value)?.code ?? null;
}
export function parseRowCount(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= MAX_ROWS ? n : null;
}
export function parseRowIndex(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < MAX_ROWS ? value : null;
}
export function parseDividerColor(value: unknown): DividerColorCode | null {
  return DIVIDER_COLORS.find((c) => c.code === value)?.code ?? null;
}
/** A divider's text; may be empty. */
export function parseDividerLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const label = value.replace(/\s+/g, " ").trim();
  return label.length <= DIVIDER_LABEL_MAX ? label : null;
}
export function parseCopies(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_COPIES ? value : null;
}

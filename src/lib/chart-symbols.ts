import type { ChartKind, Ink, LineStyle, Texture } from "./chart";

/** Built-in symbols, all drawn the same way in a box from -24 to 24: `body` is filled dark and outlined, `ink` is solid. */
type Symbol = { label: string; for: ChartKind[]; body?: string; ink?: string };
const land: ChartKind[] = ["world", "region"], town: ChartKind[] = ["city"], inside: ChartKind[] = ["interior", "deck"];
export const symbols: Record<string, Symbol> = {
  city: { label: "City", for: land, body: "M-20 18V-2H-10V-14L-4 -21L2 -14V-6H10V2H20V18Z", ink: "M-6 18V10A3 3 0 0 1 0 10V18ZM7 7H11V12H7ZM-16 4H-13V9H-16ZM-6 -10H-2V-5H-6Z" },
  town: { label: "Town", for: land, body: "M-19 16V2L-10 -8L-1 2V16ZM-1 16V-2L9 -13L19 -2V16Z", ink: "M-12 16V9H-8V16ZM7 16V7H12V16Z" },
  village: { label: "Village", for: land, body: "M-13 14V0L0 -13L13 0V14Z", ink: "M-3 14V5H3V14Z" },
  capital: { label: "Capital", for: land, body: "M0 -21L6 -7L21 -6L9 4L13 18L0 10L-13 18L-9 4L-21 -6L-6 -7Z", ink: "M0 -5A5 5 0 1 1 0 5A5 5 0 1 1 0 -5Z" },
  ruin: { label: "Ruin", for: [...land, "city"], body: "M-18 17V-9H-10V17ZM-5 17V-1L1 -5L4 1V17ZM10 17V-14L14 -10L18 -13V17Z", ink: "M-22 17H22V20H-22ZM-20 -13H-8V-9H-20Z" },
  fort: { label: "Fort", for: [...land, "city"], body: "M-19 17V-13H-12V-7H-4V-13H4V-7H12V-13H19V17Z", ink: "M-5 17V7A5 5 0 0 1 5 7V17Z" },
  tower: { label: "Tower", for: [...land, "city"], body: "M-9 19L-7 -9H-11V-19H-5V-15H-2V-19H2V-15H5V-19H11V-9H7L9 19Z", ink: "M-2 -4H2V3H-2ZM-3 19V11H3V19Z" },
  port: { label: "Port", for: [...land, "city"], ink: "M0 -21A5 5 0 0 1 2 -11.5V-7H9V-3H2V14C8 13 12 9 13 4L9 6L15 -3L20 6L16.5 5C15 13 8 19 0 20C-8 19 -15 13 -16.5 5L-20 6L-15 -3L-9 6L-13 4C-12 9 -8 13 -2 14V-3H-9V-7H-2V-11.5A5 5 0 0 1 0 -21ZM0 -18A2 2 0 1 0 0 -14A2 2 0 1 0 0 -18Z" },
  landmark: { label: "Landmark", for: [...land, "city"], body: "M0 -21L8 14H-8Z", ink: "M-14 14H14V18H-14ZM0 -10L3 4H-3Z" },
  gate: { label: "Gate", for: [...land, "city", "deck"], body: "M-19 18V-3A19 18 0 0 1 19 -3V18H11V-2A11 10 0 0 0 -11 -2V18Z", ink: "M0 -6L3 2L11 5L3 8L0 16L-3 8L-11 5L-3 2Z" },
  temple: { label: "Temple", for: [...land, "city"], body: "M-20 -6L0 -19L20 -6V-2H-20ZM-16 -2H-11V13H-16ZM-2.5 -2H2.5V13H-2.5ZM11 -2H16V13H11ZM-20 13H20V18H-20Z" },
  camp: { label: "Camp", for: land, body: "M0 -14L19 15H-19Z", ink: "M0 -1L8 15H-8ZM-1 -20H1V-13H-1Z" },
  mine: { label: "Mine", for: land, body: "M-19 17L-9 -13H9L19 17Z", ink: "M-7 17V4L0 -3L7 4V17Z" },
  mountain: { label: "Mountain", for: land, body: "M-23 17L-6 -16L3 0L9 -8L23 17Z", ink: "M-6 -16L0 -4L-5 -6L-8 -2L-11.5 -5Z" },
  hill: { label: "Hill", for: land, body: "M-22 14C-16 -8 -4 -8 1 6C6 -4 16 -4 22 14Z" },
  volcano: { label: "Volcano", for: land, body: "M-22 18L-7 -8H7L22 18Z", ink: "M-7 -8H7L4 -2L0 4L-3 -2ZM-2 -13C-6 -17 2 -18 -1 -23C5 -20 5 -16 2 -13Z" },
  tree: { label: "Tree", for: [...land, "city"], body: "M0 -20L11 -4H6L14 9H-14L-6 -4H-11Z", ink: "M-2 9H2V19H-2Z" },
  leafy: { label: "Broad tree", for: [...land, "city"], body: "M0 -18A9 9 0 0 1 9 -10A9 9 0 0 1 8 7H-8A9 9 0 0 1 -9 -10A9 9 0 0 1 0 -18Z", ink: "M-2 7H2V19H-2Z" },
  bridge: { label: "Bridge", for: [...land, "city"], body: "M-22 -4H22V13H15A7 7 0 0 0 1 13H-1A7 7 0 0 0 -15 13H-22Z" },
  market: { label: "Market", for: town, body: "M-17 -2V17H17V-2Z", ink: "M-20 -14H20L17 -2H-17ZM-4 17V5H4V17Z" },
  inn: { label: "Inn", for: town, body: "M-14 -10H7V16H-14ZM7 -4H15V9H7Z", ink: "M-14 -15H7V-9H-14ZM-9 -4H-6V11H-9ZM-2 -4H1V11H-2Z" },
  well: { label: "Well", for: town, body: "M-13 2H13V17H-13ZM-17 -9L0 -20L17 -9Z", ink: "M-12 -9H-9V2H-12ZM9 -9H12V2H9Z" },
  statue: { label: "Statue", for: town, body: "M-12 10H12V18H-12ZM-6 10L-4 -8H4L6 10Z", ink: "M0 -20A5 5 0 1 1 0 -10A5 5 0 1 1 0 -20Z" },
  door: { label: "Door", for: [...inside, "city"], body: "M-20 -4H20V4H-20Z", ink: "M-20 -8H-16V8H-20ZM16 -8H20V8H16Z" },
  window: { label: "Window", for: inside, body: "M-22 -4H22V4H-22Z", ink: "M-22 -1H22V1H-22Z" },
  stairs: { label: "Stairs", for: inside, body: "M-18 -18H18V18H-18Z", ink: "M-18 -11H18V-9H-18ZM-18 -4H18V-2H-18ZM-18 3H18V5H-18ZM-18 10H18V12H-18Z" },
  ladder: { label: "Ladder", for: inside, ink: "M-10 -21H-7V21H-10ZM7 -21H10V21H7ZM-10 -14H10V-11H-10ZM-10 -5H10V-2H-10ZM-10 4H10V7H-10ZM-10 13H10V16H-10Z" },
  table: { label: "Table", for: inside, body: "M-20 -12H20V12H-20Z", ink: "M-15 -7H15V-5.5H-15ZM-15 5.5H15V7H-15Z" },
  round: { label: "Round table", for: inside, body: "M0 -17A17 17 0 1 1 0 17A17 17 0 1 1 0 -17Z", ink: "M0 -4A4 4 0 1 1 0 4A4 4 0 1 1 0 -4Z" },
  chair: { label: "Chair", for: inside, body: "M-11 -9H11V13H-11Z", ink: "M-13 -15H13V-9H-13Z" },
  bed: { label: "Bed", for: inside, body: "M-13 -21H13V21H-13Z", ink: "M-9 -17H9V-9H-9ZM-13 -5H13V-3H-13Z" },
  chest: { label: "Chest", for: inside, body: "M-17 -12H17V12H-17Z", ink: "M-17 -3H17V-1H-17ZM-4 -6H4V4H-4Z" },
  hearth: { label: "Hearth", for: ["interior"], body: "M-19 -14H19V14H-19Z", ink: "M0 -10C8 -2 9 2 6 8C4 11 -4 11 -6 8C-9 3 -3 1 0 -10Z" },
  hatch: { label: "Hatch", for: ["deck"], body: "M-17 -17H17V17H-17Z", ink: "M0 -11A11 11 0 1 1 0 11A11 11 0 1 1 0 -11ZM0 -7A7 7 0 1 0 0 7A7 7 0 1 0 0 -7ZM-1.5 -8H1.5V8H-1.5Z" },
  console: { label: "Console", for: ["deck"], body: "M-20 10L-13 -12H13L20 10Z", ink: "M-10 -8H10L12 -1H-12ZM-13 4H-7V6H-13ZM-3 4H3V6H-3ZM7 4H13V6H7Z" },
  engine: { label: "Engine", for: ["deck"], body: "M-14 -20H14V8L20 20H-20L-14 8Z", ink: "M0 -14A7 7 0 1 1 0 0A7 7 0 1 1 0 -14ZM-14 6H14V8H-14Z" },
  dock: { label: "Airlock", for: ["deck"], body: "M-19 -13H19V13H-19Z", ink: "M-1.5 -13H1.5V13H-1.5ZM-13 -3H-6V3H-13ZM6 -3H13V3H6Z" },
};
export const symbolsFor = (kind: ChartKind) => Object.entries(symbols).sort(([, a], [, b]) => Number(b.for.includes(kind)) - Number(a.for.includes(kind)));

/** Ready-made areas and lines, so a first map needs no settings. */
export type AreaLook = { label: string; for: ChartKind[]; ink: Ink; texture: Texture; rough: number; smooth: boolean; shore: boolean; edge: Ink | null; soft: number };
const ground = (label: string, ink: Ink, texture: Texture, more: Partial<AreaLook> = {}): AreaLook => ({ label, for: [...land, "city"], ink, texture, rough: 0.25, smooth: true, shore: false, edge: null, soft: 6, ...more });
const floor = (label: string, ink: Ink, texture: Texture, more: Partial<AreaLook> = {}): AreaLook => ({ label, for: inside, ink, texture, rough: 0, smooth: false, shore: false, edge: "chalk", soft: 0, ...more });
export const areaLooks: AreaLook[] = [
  ground("Land", "land", "none", { for: land, rough: 0.7, smooth: false, shore: true, edge: "night", soft: 0 }), ground("Water", "shallow", "waves", { rough: 0.3, edge: "night", soft: 0 }), ground("Grass", "meadow", "grass"), ground("Forest", "forest", "trees"),
  ground("Marsh", "marsh", "reeds"), ground("Desert", "sand", "dunes"), ground("Snow", "snow", "dots"), ground("Rock", "rock", "cracks"), ground("Lava", "lava", "cracks"), ground("Territory", "violet", "hatch", { rough: 0, soft: 0, edge: "violet" }),
  floor("Building", "stone", "none", { for: town }), floor("Stone floor", "stone", "tiles"), floor("Wood floor", "wood", "planks"), floor("Metal deck", "rock", "plates"), floor("Hull", "night", "none"), floor("Pool", "shallow", "waves"),
];
export type LineLook = { label: string; for: ChartKind[]; style: LineStyle; ink: Ink; width: number; smooth: boolean; rough: number };
export const lineLooks: LineLook[] = [
  { label: "Road", for: [...land, "city"], style: "road", ink: "sand", width: 8, smooth: true, rough: 0 }, { label: "Track", for: [...land, "city"], style: "track", ink: "sand", width: 4, smooth: true, rough: 0 },
  { label: "River", for: [...land, "city"], style: "river", ink: "shallow", width: 9, smooth: true, rough: 0.35 }, { label: "Border", for: land, style: "border", ink: "ember", width: 5, smooth: false, rough: 0 },
  { label: "Route", for: [...land, "city", "deck"], style: "route", ink: "brass", width: 5, smooth: true, rough: 0 }, { label: "Wall", for: [...town, ...inside], style: "wall", ink: "chalk", width: 12, smooth: false, rough: 0 },
];

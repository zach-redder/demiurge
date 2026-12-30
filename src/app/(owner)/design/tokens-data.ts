/** What the sheet says about each token. Values are read from tokens.css by the browser. */
export const accents = [
  { name: "brass", use: "The main action, focus and where you are now" },
  { name: "teal", use: "Living things and success" },
  { name: "violet", use: "Ideas still being formed" },
  { name: "ember", use: "Heat, conflict and warnings" },
  { name: "pale", use: "Places, distance and drafts" },
] as const;
export const surfaces = [
  { name: "canvas", use: "The page" },
  { name: "panel", use: "Sidebar and cards" },
  { name: "raised", use: "Inputs and hover" },
  { name: "overlay", use: "Menus and dialogs" },
] as const;
export const spaces = [1, 2, 3, 4, 6, 8, 12, 16, 24] as const;
export const spacePixels = spaces.map((s) => s * 4);

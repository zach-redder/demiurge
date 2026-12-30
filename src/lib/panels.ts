export const PANELS_COOKIE = "demiurge-panels";
/** Whether the editor may mark texts. Off until the owner turns it on. */
export const EDITING_COOKIE = "demiurge-editing";
export type Panels = { sidebar: boolean; aside: boolean };

/** Which panels are open is kept in a cookie so the page is right from its first paint. */
export const readPanels = (value: string | undefined): Panels => ({ sidebar: value?.[0] !== "0", aside: value?.[1] === "1" });
export const writePanels = (p: Panels) => `${Number(p.sidebar)}${Number(p.aside)}`;

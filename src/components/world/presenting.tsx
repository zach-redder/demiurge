"use client";

import { createContext, useContext, type ReactNode } from "react";
import { PRESENTING_COOKIE } from "@/lib/panels";
import { saveEverything } from "@/lib/autosave";

const Ctx = createContext(false), SIGNAL = "demiurge:presenting";
export const PresentingProvider = ({ on, children }: { on: boolean; children: ReactNode }) => <Ctx.Provider value={on}>{children}</Ctx.Provider>;
/** Whether an audience is looking: nothing can be edited, and the server leaves secrets out. */
export const usePresenting = () => useContext(Ctx);

/**
 * Enters or leaves presentation mode. The page loads again from nothing, so no secret read before stays in memory.
 * Returns false, and changes nothing, while something typed hasn't been saved.
 */
export async function present(on: boolean) {
  if (!(await saveEverything())) return false;
  document.cookie = `${PRESENTING_COOKIE}=${Number(on)}; path=/; samesite=lax`;
  try { localStorage.setItem(SIGNAL, String(Date.now())); } catch { /* Other tabs find out on their next click */ }
  window.location.reload();
  return true;
}
/** Other tabs may be showing secrets, so they load again too. So does a page the browser kept whole for the back button. */
export function followPresenting() {
  const other = (e: StorageEvent) => { if (e.key === SIGNAL) window.location.reload(); }, back = (e: PageTransitionEvent) => { if (e.persisted) window.location.reload(); };
  window.addEventListener("storage", other); window.addEventListener("pageshow", back);
  return () => { window.removeEventListener("storage", other); window.removeEventListener("pageshow", back); };
}

const nothing = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
/** Where unsaved work is kept in this browser. While presenting it's neither shown nor touched. */
export const keptWork = (presenting: boolean): Pick<Storage, "getItem" | "setItem" | "removeItem"> => (presenting || typeof localStorage === "undefined" ? nothing : localStorage);

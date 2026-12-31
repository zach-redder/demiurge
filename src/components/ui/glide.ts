"use client";

const length = () => { const t = getComputedStyle(document.documentElement).getPropertyValue("--t-panel").trim(); return parseFloat(t) * (t.endsWith("ms") ? 1 : 1000) || 0; };
let frame = 0;
const stop = () => cancelAnimationFrame(frame);
/** Scrolls the page by this much, as quickly as everything else here moves. The owner's own scrolling always wins. */
export function glide(by: number) {
  stop(); if (Math.abs(by) < 2) return;
  const from = window.scrollY, ms = length(); if (!ms) return window.scrollTo(0, from + by);
  const start = performance.now();
  window.addEventListener("wheel", stop, { once: true, passive: true }); window.addEventListener("touchstart", stop, { once: true, passive: true });
  const step = (now: number) => { const t = Math.min(1, Math.max(0, (now - start) / ms)); window.scrollTo(0, from + by * (1 - (1 - t) ** 3)); if (t < 1) frame = requestAnimationFrame(step); };
  frame = requestAnimationFrame(step);
}
/** How much of the window can be seen, less what an on-screen keyboard covers */
export const seenHeight = () => window.visualViewport?.height ?? window.innerHeight;

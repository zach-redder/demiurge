"use client";

/** Where the keyboard was when each open dialog first took the focus. */
const before = new WeakMap<Element, HTMLElement>();
if (typeof document !== "undefined") document.addEventListener("focusin", ({ target, relatedTarget: from }) => {
  const dialog = (target as Element).closest?.('[role="dialog"], [role="alertdialog"]');
  if (!dialog || before.has(dialog) || !(from instanceof HTMLElement) || dialog.contains(from)) return;
  const menu = from.closest('[role="menu"]')?.getAttribute("aria-labelledby"); // A menu is gone by the time the dialog closes, but its button isn't
  before.set(dialog, (menu && document.getElementById(menu)) || from);
}, true);

/**
 * Gives the keyboard back when a dialog closes. Radix does this only for a dialog with its own trigger;
 * most of ours are opened by a shortcut, a menu or a command.
 */
export const returnFocus = {
  onCloseAutoFocus: (e: Event) => {
    const dialog = e.target as Element, now = document.activeElement, back = before.get(dialog); before.delete(dialog);
    if (now && now !== document.body && !dialog.contains(now)) return e.preventDefault(); // Something else has it already
    if (back?.isConnected) { e.preventDefault(); back.focus(); }
  },
};

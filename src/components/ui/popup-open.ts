/** Whether something is open over the page that Escape should close first. */
export const popupOpen = () => Boolean(document.querySelector("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]"));
/** Whether a key belongs to what's being typed or chosen, not to the screen behind it. */
export const typing = (e: Event) => e.target instanceof Element && Boolean(e.target.closest("textarea, select, [contenteditable=true], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=combobox], input:not([type=range]):not([type=checkbox]):not([type=color])"));

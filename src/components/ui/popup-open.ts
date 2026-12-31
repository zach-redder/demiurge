/** Whether something is open over the page that Escape should close first. */
export const popupOpen = () => Boolean(document.querySelector("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]"));

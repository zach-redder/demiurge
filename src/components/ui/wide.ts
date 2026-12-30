/** Whether the window is at least as wide as one of the breakpoint tokens. */
export const wide = (breakpoint: "--breakpoint-md" | "--breakpoint-lg" | "--breakpoint-xl") => window.matchMedia(`(min-width: ${getComputedStyle(document.documentElement).getPropertyValue(breakpoint)})`).matches;

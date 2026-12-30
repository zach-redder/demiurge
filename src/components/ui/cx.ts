import { clsx, type ClassValue } from "clsx";

export const cx = (...v: ClassValue[]) => clsx(v);
export type Accent = "brass" | "teal" | "violet" | "ember" | "pale" | "faint";

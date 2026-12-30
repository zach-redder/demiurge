import { clsx, type ClassValue } from "clsx";

export const cx = (...v: ClassValue[]) => clsx(v);
export const accents = ["brass", "teal", "violet", "ember", "pale", "faint"] as const;
export type Accent = (typeof accents)[number];

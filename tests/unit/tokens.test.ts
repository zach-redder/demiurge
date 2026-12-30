import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles/tokens.css", "utf8");
const hex = (name: string) => {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`Missing token ${name}`);
  return m[1];
};
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(hex(a)), lum(hex(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const surfaces = ["canvas", "panel", "raised", "overlay"];

describe("token contrast", () => {
  const readable = ["text", "muted", "faint", "brass", "teal", "violet", "ember", "pale", "danger"];
  it.each(readable.flatMap((f) => surfaces.map((s) => [f, s])))("%s on %s is readable", (f, s) => {
    expect(ratio(f, s)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(["text", "muted", "brass"].flatMap((f) => ["dusk", "tide"].map((s) => [f, s])))("%s on the %s nebula is readable", (f, s) => {
    expect(ratio(f, s)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(surfaces)("control outlines show on %s", (s) => {
    expect(ratio("control", s)).toBeGreaterThanOrEqual(3);
  });
});

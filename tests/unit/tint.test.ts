import { describe, expect, it } from "vitest";
import { tintOf } from "@/lib/tint";

const px = (...colors: [number, number, number, number?][]) => new Uint8ClampedArray(colors.flatMap(([r, g, b, a = 255]) => Array.from({ length: 50 }, () => [r, g, b, a]).flat()));
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe("the color a picture gives its page", () => {
  it("takes after the picture", () => {
    const [r, , b] = rgb(tintOf(px([190, 110, 50], [140, 80, 40]))), [r2, , b2] = rgb(tintOf(px([60, 110, 190], [30, 50, 90])));
    expect(r).toBeGreaterThan(b + 40); expect(b2).toBeGreaterThan(r2 + 40);
  });
  it("can always be read, whatever the picture", () => {
    const overlay = [0x1c, 0x24, 0x39];
    for (let h = 0; h < 360; h += 15) for (const v of [30, 120, 255]) { const at = (n: number) => { const k = (n + h / 60) % 6; return v * (1 - Math.max(0, Math.min(k, 4 - k, 1))); }, hex = tintOf(px([at(5), at(3), at(1)])); expect(hex).toMatch(/^#[0-9a-f]{6}$/); expect(contrast(rgb(hex), overlay), `${h} ${v}`).toBeGreaterThan(4.5); }
  });
  it("stays grey for a grey picture, and never fails on an empty or see-through one", () => {
    for (const p of [px([20, 20, 20], [200, 200, 200]), px([255, 0, 0, 0]), new Uint8ClampedArray(0)]) { const [r, g, b] = rgb(tintOf(p)); expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(6); }
  });
  it("isn't thrown off by a black sky", () => { const [r, g, b] = rgb(tintOf(px([2, 2, 6], [2, 2, 6], [2, 2, 6], [2, 2, 6], [200, 90, 40]))); expect(r).toBeGreaterThan(g); expect(g).toBeGreaterThan(b); });
});

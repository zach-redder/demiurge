/** The colour a picture gives its page. Found once, in the browser, when the picture is chosen. */
export type Cover = { /** The picture in the library */ id: string; /** Which part shows, from 0 at the top to 100 at the bottom */ y: number; tint: string };

/** A page with a cover takes its light from it instead of from its type. */
export const tinted = (cover: Cover | null | undefined) => (cover ? ({ "--accent": cover.tint } as React.CSSProperties) : undefined);

const toLinear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toByte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
/** From red, green and blue to lightness and the two color axes the eye works with */
function toLab(r: number, g: number, b: number): [number, number, number] {
  const [x, y, z] = [toLinear(r), toLinear(g), toLinear(b)], l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z), m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z), s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const PARTS = 24, LIGHT = 0.78, STRONGEST = 0.12;
/** The main color of a picture's pixels, always at the same light, so it can be read on every surface here whatever the picture is. */
export function tintOf(pixels: Uint8ClampedArray): string {
  const wheel = Array.from({ length: PARTS }, () => ({ weight: 0, a: 0, b: 0 })); let strength = 0, seen = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [L, a, b] = toLab(pixels[i], pixels[i + 1], pixels[i + 2]), c = Math.hypot(a, b); seen++; strength += c;
    // Near black and near white say little about a picture's color.
    const weight = c * Math.min(1, L * 3) * Math.min(1, (1 - L) * 5 + 0.2), part = wheel[Math.floor(((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * PARTS) % PARTS];
    part.weight += weight; part.a += a * weight; part.b += b * weight;
  }
  // A color rarely sits in one part of the wheel, so its neighbours count with it.
  const joined = wheel.map((_, i) => [i - 1, i, i + 1].map((n) => wheel[(n + PARTS) % PARTS]).reduce((x, p) => ({ weight: x.weight + p.weight, a: x.a + p.a, b: x.b + p.b }))), best = joined.reduce((x, p) => (p.weight > x.weight ? p : x)), size = Math.hypot(best.a, best.b);
  // A grey picture stays nearly grey instead of being given a color it doesn't have.
  const chroma = seen && size ? Math.min(STRONGEST, (strength / seen) * 2.4) : 0, [a, b] = size ? [(best.a / size) * chroma, (best.b / size) * chroma] : [0, 0];
  // The strongest colors don't exist at this light, so they're softened until they do.
  let k = 1; while (k > 0 && fromOklab(LIGHT, a * k, b * k).some((v) => v < 0 || v > 1)) k -= 0.05;
  return `#${fromOklab(LIGHT, a * Math.max(0, k), b * Math.max(0, k)).map((v) => toByte(v).toString(16).padStart(2, "0")).join("")}`;
}

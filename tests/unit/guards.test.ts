import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk("src").filter((f) => /\.tsx?$/.test(f)).map((path) => ({ path: relative("src", path).split(sep).join("/"), code: readFileSync(path, "utf8") }));

/** Better Auth's own endpoint is the only one that answers strangers. Scheduled work is private on Vercel, and behind the proxy's sign-in check anywhere else. */
const SCHEDULED = ["app/api/scheduled/backup/route.ts"], PUBLIC_ROUTES = ["app/api/auth/[...all]/route.ts", ...SCHEDULED];
const METHODS = "GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS";

export function unguardedRoute(code: string) {
  const exported = [...code.matchAll(new RegExp(`export\\s+(?:async\\s+)?(?:const|function|let|var)\\s+(${METHODS})\\b([^\\n]*)`, "g"))];
  if (!exported.length || /export\s*(?:\{|\*)/.test(code)) return true;
  return exported.some(([, , rest]) => !/^\s*=\s*ownerRoute\(/.test(rest));
}
export function unguardedAction(code: string) {
  const lines = code.split("\n").filter((l) => /^export\s/.test(l) && !/^export\s+(type|interface)\s/.test(l));
  return lines.some((l) => !/^export const \w+ = ownerAction\(/.test(l));
}
const isActions = (code: string) => /^\s*["']use server["']/.test(code);

describe("every way in checks for the owner", () => {
  const routes = files.filter((f) => /^app\/.*\/?route\.tsx?$/.test(f.path) && !PUBLIC_ROUTES.includes(f.path));
  it.each(routes.map((r) => [r.path, r.code]))("route %s uses ownerRoute", (_, code) => expect(unguardedRoute(code)).toBe(false));

  it.each(SCHEDULED)("%s has no public address on Vercel", (path) => {
    const config = JSON.parse(readFileSync("vercel.json", "utf8")) as { functions: Record<string, { experimentalTriggers: object[] }>; schedules: Record<string, { function?: string; path?: string }> };
    expect(config.functions[`src/${path}`]?.experimentalTriggers).toEqual([{ type: "schedule/v1beta" }]); expect(Object.values(config.schedules).map((s) => [s.function, s.path])).toContainEqual([path.replace("app/", "").replace("/route.ts", ""), undefined]);
    expect([...files.find((f) => f.path === path)!.code.matchAll(/export .*/g)].map(String)).toEqual([expect.stringMatching(/^export const POST = handleSchedule\(/)]);
  });
  const actions = files.filter((f) => isActions(f.code));
  it("server actions all use ownerAction", () => expect(actions.filter((a) => unguardedAction(a.code)).map((a) => a.path)).toEqual([]));
  it("no server action hides inside a component", () => {
    expect(files.filter((f) => !isActions(f.code) && /["']use server["']/.test(f.code)).map((f) => f.path)).toEqual([]);
  });
  it("only sign-in sits outside the owner's pages", () => {
    const outside = files.filter((f) => /^app\/.*page\.tsx$/.test(f.path) && !f.path.startsWith("app/(owner)/")).map((f) => f.path);
    expect(outside).toEqual(["app/(public)/sign-in/page.tsx"]);
  });
  it("the owner's layout has the gate", () => {
    expect(files.find((f) => f.path === "app/(owner)/layout.tsx")?.code).toMatch(/await requireOwner\(\)/);
  });
});

describe("the scan itself", () => {
  it("catches unguarded code", () => {
    expect(unguardedRoute("export async function GET() {}")).toBe(true);
    expect(unguardedRoute("export const GET = async () => {}")).toBe(true);
    expect(unguardedRoute('export { GET } from "./x"')).toBe(true);
    expect(unguardedRoute("export const GET = ownerRoute(async () => {})\nexport async function POST() {}")).toBe(true);
    expect(unguardedRoute("export const GET = ownerRoute(async () => {})")).toBe(false);
    expect(unguardedAction('"use server";\nexport async function save() {}')).toBe(true);
    expect(unguardedAction('"use server";\nexport const save = ownerAction(async () => {})')).toBe(false);
  });
});

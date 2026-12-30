import { describe, expect, it } from "vitest";
import { findViolations } from "../../scripts/check-tokens.mjs";

const rules = (code: string, file = "src/a.tsx") => findViolations(code, file).map((v) => v.rule);

describe("check-tokens", () => {
  it("flags raw colors", () => {
    expect(rules(`<i style={{ color: "#ff0000" }} />`)).toEqual(["raw color"]);
    expect(rules(`a { color: rgb(1 2 3); }`, "src/a.css")).toEqual(["raw color"]);
  });
  it("flags arbitrary utility values, including behind variants", () => {
    expect(rules(`<i className="p-[13px]" />`)).toContain("arbitrary value");
    expect(rules(`<i className="md:hover:bg-[red]" />`)).toContain("arbitrary value");
  });
  it("flags raw sizes and durations", () => {
    expect(rules(`a { margin: 13px; }`, "src/a.css")).toEqual(["raw size or duration"]);
    expect(rules(`a { transition: all 300ms; }`, "src/a.css")).toEqual(["raw size or duration"]);
  });
  it("allows variants, token variables, hairlines and in-page links", () => {
    const ok = `<a href="#color" className="data-[state=open]:bg-panel group-data-[on=true]/x:p-4 [&_svg]:size-4 w-(--radix-x)" />`;
    expect(rules(ok)).toEqual([]);
    expect(rules(`a { border: 1px solid var(--color-line); }`, "src/a.css")).toEqual([]);
  });
  it("reports the line", () => {
    expect(findViolations(`ok\n"#abcdef"`, "src/a.tsx")[0].line).toBe(2);
  });
});

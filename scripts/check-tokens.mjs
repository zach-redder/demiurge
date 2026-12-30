// Fails when code uses a color, size or duration that is not a design token.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const RULES = [
  { rule: "raw color", test: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab)\(/g },
  { rule: "arbitrary value", test: /(?<![\w-])-?[a-z][\w-]*-\[[^\]\s]+\](?![:/\w])/g },
  { rule: "raw size or duration", test: /(?<![\w.#-])(?!(?:0|1|2)px\b)\d*\.?\d+(?:px|rem|ms)\b/g },
];

export function findViolations(code, file) {
  const found = [];
  code.split("\n").forEach((text, i) => {
    for (const { rule, test } of RULES) {
      for (const m of text.matchAll(test)) {
        if (rule === "raw color" && /href=["'{`]*$/.test(text.slice(0, m.index))) continue;
        if (rule === "raw size or duration" && /-\[[^\]]*$/.test(text.slice(0, m.index))) continue;
        found.push({ file, line: i + 1, rule, match: m[0] });
      }
    }
  });
  return found;
}

function* files(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.(tsx?|css)$/.test(e.name) && e.name !== "tokens.css") yield p;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = [...files("src")].flatMap((f) => findViolations(readFileSync(f, "utf8"), f));
  for (const v of found) console.error(`${v.file}:${v.line}  ${v.rule}: ${v.match}`);
  if (found.length) {
    console.error(`\n${found.length} value(s) outside the design tokens. Use or add a token in src/styles/tokens.css.`);
    process.exit(1);
  }
  console.log("Design tokens: clean.");
}

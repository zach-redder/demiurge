import { inspect } from "node:util";
import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { safeError } from "@/server/safe-error";

const pg = () => Object.assign(new Error('duplicate key value violates unique constraint "x"'), { severity: "ERROR", code: "23505", constraint: "idx_entries_x", table: "entries", detail: "Key (title)=(The hidden heir) already exists." });

describe("errors that reach the logs", () => {
  it("say what failed without the owner's words", () => {
    for (const error of [new DrizzleQueryError("insert into entries values ($1)", ["The hidden heir\n    at the gate"], pg()), pg(), new Error("outer", { cause: new DrizzleQueryError("select $1", ["The hidden heir"], pg()) })]) {
      const logged = inspect(safeError(error), { depth: 9 });
      expect(logged).not.toContain("hidden heir");
      expect(logged).not.toContain("at the gate");
      expect(logged).toContain("23505");
      expect(logged).toContain("idx_entries_x");
      expect(logged).toContain("safe-error.test"); // Still says where
    }
  });
  it("leave other errors alone", () => { const e = Object.assign(new Error("NEXT_REDIRECT"), { digest: "x" }); expect(safeError(e)).toBe(e); expect(safeError("text")).toBe("text"); });
});

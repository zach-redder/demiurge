import { describe, expect, it } from "vitest";
import { assertLocalDatabase } from "@/server/db/local-only";

describe("assertLocalDatabase", () => {
  it.each(["postgres://u@127.0.0.1:5440/d", "postgres://u@localhost/d", "postgres://u@[::1]:5440/d"])("allows %s", (url) => {
    expect(() => assertLocalDatabase(url)).not.toThrow();
  });
  it.each([
    "postgres://u:p@ep-cool-1.neon.tech/d", "postgres://u@localhost.evil.test/d", "postgres://localhost@db.example.com/d",
    "postgres://u@localhost/d?host=db.example.com", "", undefined, "not a url",
  ])("refuses %s", (url) => {
    expect(() => assertLocalDatabase(url)).toThrow(/local/i);
  });
});

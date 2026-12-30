import { describe, expect, it } from "vitest";
import { isOwnerEmail } from "@/server/owner";

describe("isOwnerEmail", () => {
  it("accepts the owner, ignoring case and stray spaces", () => {
    expect(isOwnerEmail(" Owner@Example.com ", "owner@example.com")).toBe(true);
  });
  it.each(["other@example.com", "owner@example.com.evil.test", "owner+x@example.com", "", null, undefined])("rejects %s", (email) => {
    expect(isOwnerEmail(email, "owner@example.com")).toBe(false);
  });
  it.each(["", "  ", undefined])("lets nobody in when no owner is set (%s)", (owner) => {
    expect(isOwnerEmail("", owner)).toBe(false);
    expect(isOwnerEmail("owner@example.com", owner)).toBe(false);
  });
});

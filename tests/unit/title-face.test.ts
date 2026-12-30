import { describe, expect, it } from "vitest";
import { titleFace } from "@/lib/title-face";

describe("titleFace", () => {
  it("sets short names in the display face", () => expect(titleFace("Harrowmere")).toBe("display"));
  it("sets long titles in the reading face", () => expect(titleFace("The Winter the Kilns Went Out")).toBe("reading"));
  it("respects a type that always reads as prose", () => expect(titleFace("Kilns", "reading")).toBe("reading"));
});

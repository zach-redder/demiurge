import { describe, expect, it } from "vitest";
import { buildPrompt, noLook } from "@/lib/prompt";

const sheet = { ...noLook, features: "Burn scar on the left hand\nGray braid", prompt: "Weathered, watchful", avoid: "Armor", palette: [{ name: "Coat", hex: "#334455" }], pictures: ["a"] }, guide = { ...noLook, mood: "Quiet and heavy.", lighting: "One warm source", prompt: "Painted, visible brushwork", avoid: "Lens flare.", palette: [{ name: "", hex: "#112233" }] };
describe("a prompt with its references", () => {
  it("joins the page, its sheet and the style guide, subject first", () => expect(buildPrompt({ title: "Sample Warden", summary: "Keeps the fire", ask: "Standing at a kiln door", sheet, guide }).split("\n")).toEqual([
    "Standing at a kiln door.", "Sample Warden: Keeps the fire.", "Distinguishing features: Burn scar on the left hand, Gray braid.", "Weathered, watchful.", "Colors: Coat #334455.", "Mood: Quiet and heavy.", "Lighting: One warm source.", "Painted, visible brushwork.", "Overall palette: #112233.", "Match the attached reference images.", "Avoid: Armor, Lens flare.",
  ]));
  it("works with neither, and says nothing about what's missing", () => expect(buildPrompt({ title: "Lamp", summary: "", sheet: null, guide: null })).toBe("Lamp."));
});

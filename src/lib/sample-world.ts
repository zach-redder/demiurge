import type { Accent } from "@/components/ui/cx";

/** An invented world for the component sheet, tests and local demos. Never the owner's own work. */
export type Canon = "Brainstorm" | "Draft" | "Canon" | "Retired";
export type SampleType = { name: string; icon: string; accent: Accent; face: "display" | "reading" };
export type SampleEntry = {
  id: string; title: string; type: keyof typeof sampleTypes; summary: string; canon: Canon; tags: string[];
};

export const sampleTypes = {
  moon: { name: "Moon", icon: "moon", accent: "pale", face: "display" },
  character: { name: "Character", icon: "user", accent: "teal", face: "display" },
  faction: { name: "Faction", icon: "flag", accent: "ember", face: "display" },
  creature: { name: "Creature", icon: "bird", accent: "violet", face: "display" },
  piece: { name: "Short story", icon: "book", accent: "brass", face: "reading" },
} satisfies Record<string, SampleType>;

export const sampleEntries: SampleEntry[] = [
  { id: "harrowmere", title: "Harrowmere", type: "moon", canon: "Canon", tags: ["glassmaking", "cold"],
    summary: "A marsh moon where peat fires burn under the ice and every town is built around a kiln." },
  { id: "ilse", title: "Ilse Varnholt", type: "character", canon: "Canon", tags: ["kiln-warden"],
    summary: "The youngest warden Cinderwick has had, and the only one who admits to being afraid of fire." },
  { id: "glaziers", title: "The Glaziers", type: "faction", canon: "Draft", tags: ["trade"],
    summary: "They own no kilns. They own the sand, which has turned out to be better." },
  { id: "heron", title: "Ash Heron", type: "creature", canon: "Brainstorm", tags: ["birds"],
    summary: "Nests in warm chimneys and takes the soot along when it leaves." },
  { id: "winter", title: "The Winter the Kilns Went Out", type: "piece", canon: "Draft", tags: ["first cycle"],
    summary: "Eleven days without fire, told by the person who let it die." },
  { id: "salt", title: "Old Salt Road", type: "moon", canon: "Retired", tags: [],
    summary: "Replaced by the causeway in the second draft." },
];

export const sampleById = (id: string) => {
  const found = sampleEntries.find((e) => e.id === id);
  if (!found) throw new Error(`No sample entry called ${id}`);
  return found;
};

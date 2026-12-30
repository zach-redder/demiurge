export type Section = { slug: string; label: string; icon: string; about: string; next: string };

/** The places in the sidebar. These are parts of the tool, not of any world. */
export const sections: Section[] = [
  { slug: "universe", label: "Universe", icon: "star", about: "How your cosmos works: its cosmology, physics, systems and laws.", next: "Pages for rules, laws and systems arrive with entries." },
  { slug: "map", label: "Map", icon: "map", about: "Every star, world and route, placed in space you can fly through.", next: "The 3D map arrives after the timelines." },
  { slug: "worlds", label: "Worlds", icon: "planet", about: "Star systems, planets, moons and the places on them.", next: "World pages arrive with entries; surface maps come later." },
  { slug: "characters", label: "Characters", icon: "user", about: "Everyone who matters, and what they are to each other.", next: "Character pages arrive with entries; relationship webs come later." },
  { slug: "peoples", label: "Peoples and cultures", icon: "users", about: "Species, cultures, factions, faiths and languages.", next: "These pages arrive with entries; family trees come later." },
  { slug: "lore", label: "Lore", icon: "scroll", about: "Myths, events, artifacts and everything half remembered.", next: "Lore pages arrive with entries." },
  { slug: "stories", label: "Stories and media", icon: "book", about: "Every novel, script, comic, album and game, from first idea to release.", next: "Pieces and their release slate arrive with the timelines." },
  { slug: "timeline", label: "Timeline", icon: "hourglass", about: "What happened when, in your own calendar.", next: "The release slate and story chronology arrive after entries." },
  { slug: "workshop", label: "Workshop", icon: "wrench", about: "Templates, checks, media and settings.", next: "Types, fields and settings arrive with entries." },
];

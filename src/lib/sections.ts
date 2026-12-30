export type Section = { slug: string; label: string; icon: string; about: string; /** Whether it lists pages, or is a view of its own */ lists: boolean; next?: string };

/** The places in the sidebar. These are parts of the tool, not of any world. */
export const sections: Section[] = [
  { slug: "universe", label: "Universe", icon: "star", about: "How your cosmos works: its cosmology, physics, systems and laws.", lists: true },
  { slug: "map", label: "Map", icon: "map", about: "Every star, world and route, placed in space you can fly through.", lists: false },
  { slug: "worlds", label: "Worlds", icon: "planet", about: "Star systems, planets, moons and the places on them.", lists: true },
  { slug: "characters", label: "Characters", icon: "user", about: "Everyone who matters, and what they are to each other.", lists: true },
  { slug: "peoples", label: "Peoples and cultures", icon: "users", about: "Species, cultures, factions, faiths and languages.", lists: true },
  { slug: "lore", label: "Lore", icon: "scroll", about: "Myths, events, artifacts and everything half remembered.", lists: true },
  { slug: "stories", label: "Stories and media", icon: "book", about: "Every novel, script, comic, album and game, from first idea to release.", lists: true },
  { slug: "timeline", label: "Timeline", icon: "hourglass", about: "When each story comes out, and when it happens.", lists: false },
  { slug: "workshop", label: "Workshop", icon: "wrench", about: "Templates, checks, media and settings.", lists: true },
];

/** Pages that work on the world as a whole. They're reached from the Workshop and the palette. */
export const tools: { href: string; label: string; icon: string; about: string; words: string[]; /** Not for an audience */ yours?: true }[] = [
  { href: "/production", label: "Production", icon: "handshake", about: "Open tasks and commissions across every piece, and what you owe.", words: ["tasks", "commissions", "budget", "money", "deadlines"], yours: true },
  { href: "/coverage", label: "Coverage", icon: "compass", about: "Where your stories don’t go yet, and who has been missing.", words: ["gaps", "appearances", "unused"], yours: true },
  { href: "/names", label: "Names", icon: "quotes", about: "New names that sound like the ones you already gave, or made from the words of your languages.", words: ["name", "generator", "language", "random"], yours: true },
  { href: "/library", label: "Media library", icon: "image", about: "Every picture, sound and video, with who made it and where it’s used.", words: ["images", "audio", "assets", "credits"] },
  { href: "/flags", label: "Flags", icon: "flag", about: "Every spot you marked to come back to.", words: ["questions", "todo"], yours: true },
  { href: "/graph", label: "Graph", icon: "graph", about: "The whole web of pages and links.", words: ["links", "web"] },
  { href: "/search", label: "Search", icon: "search", about: "Find anything, filter it, and save the view.", words: ["views", "filter", "find"] },
  { href: "/import", label: "Import and export", icon: "archive", about: "Bring in your own documents, or take everything out.", words: ["backup", "markdown", "word", "download"], yours: true },
  { href: "/trash", label: "Trash", icon: "trash", about: "What you deleted in the last 30 days.", words: ["deleted", "restore"], yours: true },
  { href: "/settings", label: "Settings", icon: "gear", about: "The types, facts and relations your world is made of, and how the assistant works.", words: ["types", "fields", "relations", "templates", "assistant", "claude", "limit", "cost"], yours: true },
];

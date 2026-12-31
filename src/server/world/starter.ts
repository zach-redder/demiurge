import type { Accent } from "@/components/ui/cx";
import type { Look, PathLook } from "@/lib/map";
import { titleStyles } from "@/lib/story";
import { PART, starterWorkspaces } from "@/lib/work";
import type { FieldKind } from "@/lib/world";

/** What a new universe starts with. After that it is data the owner edits; none of this is read again. */
export const starterRelations: [key: string, name: string, inverse: string][] = [
  ["mentions", "mentions", "mentioned in"],
  ["related", "related to", "related to"],
  ["homeworld", "home world", "homeworld of"],
  ["orbits", "orbits", "has moon"],
  ["located_in", "located in", "contains"],
  ["member_of", "member of", "has member"],
  ["species", "is a", "includes"],
  ["culture", "belongs to culture", "culture of"],
  ["speaks", "speaks", "spoken by"],
  ["follows", "follows", "followed by"],
  ["parent_of", "parent of", "child of"],
  ["married_to", "married to", "married to"],
  ["ally_of", "ally of", "ally of"],
  ["enemy_of", "enemy of", "enemy of"],
  ["leads", "leads", "led by"],
  ["owns", "owns", "owned by"],
  ["made_by", "made by", "made"],
  ["ship_class", "of class", "class of"],
  ["has_ability", "has ability", "ability of"],
  ["rests_on", "rests on", "underpins"],
  ["decreed_by", "decreed by", "decreed"],
  ["holds_in", "holds in", "has law"],
  ["appears_in", "appears in", "features"],
  ["set_in", "set in", "setting of"],
  ["sequel_to", "sequel to", "prequel to"],
  ["part_of", "part of", "has part"],
  ["causes", "causes", "caused by"],
  ["reveals", "reveals", "revealed by"],
  ["shows", "shows", "shown in"],
  ["unfolds_in", "unfolds in", "advances"],
  ["hinted_in", "hinted in", "hints at"],
  ["revealed_in", "revealed in", "reveals"],
  ["worked_on", "worked on", "made with"],
  ["travels", "travels on", "undertaken by"],
  ["calls_at", "calls at", "visited by"],
  ["serves", "serves", "served by"],
  ["gathers", "gathers", "gathered in"],
  ["seen_through", "seen through", "point of view of"],
  ["hidden_in", "hidden in", "hides"],
  ["unlocks", "unlocks", "unlocked by"],
  ["uses", "uses", "used by"],
  ["map_of", "map of", "mapped in"],
  ["comes_from", "comes from", "root of"],
  ["heir_to", "heir to", "has heir"],
  ["hides", "hides", "hidden by"],
];

/** Goes up when something is added below. Universes that already exist are then offered what is marked with a newer number, once. */
export const STARTER_VERSION = 7;

export type StarterField = { /** For facts the timelines read */ key?: string; since?: number; label: string; kind: FieldKind; choices?: string[]; to?: string[]; relation?: string; inverse?: boolean; secret?: boolean };
export type StarterType = {
  since?: number; key: string; name: string; plural?: string; group: string; section: string; icon: string; accent: Accent;
  face?: "display" | "reading"; layout?: string; fields?: StarterField[]; sections?: string[]; /** Since version 3 */ map?: Partial<Look>;
};
const text = (label: string): StarterField => ({ label, kind: "text" });
const long = (label: string): StarterField => ({ label, kind: "long" });
const one = (label: string, relation: string, to: string[]): StarterField => ({ label, kind: "link", relation, to });
const many = (label: string, relation: string, to: string[], inverse?: boolean): StarterField => ({ label, kind: "links", relation, to, inverse });
const pick = (label: string, ...choices: string[]): StarterField => ({ label, kind: "choice", choices });

const number = (label: string): StarterField => ({ label, kind: "number" });

const keyed = (key: string, f: StarterField, since?: number): StarterField => ({ ...f, key, since });
const style = keyed("title_style", pick("Title style", ...titleStyles), 2);

const part = (key: string, name: string, icon: string, accent: Accent, fields: StarterField[] = [], plural?: string): StarterType => ({ since: 4, key, name, plural, group: "Inside a piece", section: "", icon, accent, face: "reading", layout: PART, fields });
const worldSections = ["Overview", "Geography", "Peoples and cultures", "History", "Politics", "Economy", "Places of note", "In the stories"];
const settled = [text("Climate"), text("Day length"), text("Population"), many("Rulers", "leads", ["faction", "house", "character"], true), text("Resources")];
const places = ["region", "system", "world", "moon", "station"];

export const starterTypes: StarterType[] = [
  // Cosmos
  { key: "universe", name: "Universe", group: "Cosmos", section: "universe", icon: "star", accent: "brass", sections: ["Overview", "How it works", "Where to begin"] },
  { key: "region", name: "Region", group: "Cosmos", section: "worlds", icon: "compass", accent: "violet", fields: [one("Within", "located_in", ["region"])] },
  { key: "system", map: { kind: "star", size: 2, color: "brass", glow: 1.2 }, name: "Star system", group: "Cosmos", section: "worlds", icon: "star", accent: "brass", fields: [one("Region", "located_in", ["region"]), text("Star")] },
  { key: "world", map: { kind: "planet", size: 1, color: "pale", glow: 0.4 }, name: "World", group: "Cosmos", section: "worlds", icon: "planet", accent: "pale", layout: "world", fields: [one("Star system", "located_in", ["system", "region"]), ...settled], sections: worldSections },
  { key: "moon", map: { kind: "moon", size: 0.4, color: "faint", glow: 0.2 }, name: "Moon", group: "Cosmos", section: "worlds", icon: "moon", accent: "pale", layout: "world", fields: [one("Orbits", "orbits", ["world"]), ...settled], sections: worldSections },
  { key: "station", map: { kind: "station", size: 0.5, color: "pale", glow: 0.5 }, name: "Station or port", plural: "Stations and ports", group: "Cosmos", section: "worlds", icon: "buildings", accent: "pale", layout: "world", fields: [one("Location", "located_in", places), ...settled], sections: worldSections },
  { key: "gate", map: { kind: "gate", size: 0.8, color: "brass", glow: 0.9 }, name: "Bellgate", group: "Cosmos", section: "worlds", icon: "gate", accent: "brass", fields: [one("Location", "located_in", places), text("Leads to")] },
  { key: "phenomenon", map: { kind: "nebula", size: 6, color: "violet", glow: 0.8 }, name: "Phenomenon", plural: "Phenomena", group: "Cosmos", section: "worlds", icon: "sparkle", accent: "violet", fields: [one("Location", "located_in", places), text("Effects")] },
  { key: "path", name: "Path", group: "Cosmos", section: "worlds", icon: "path", accent: "teal", fields: [keyed("joins", many("Joins", "related", places))] },
  { since: 5, key: "chart", name: "Map", group: "Cosmos", section: "worlds", icon: "map", accent: "brass", face: "reading", layout: "chart", fields: [keyed("shows", one("Shows", "map_of", [...places, "ship", "ship_class"]))] },
  // People
  { key: "character", name: "Character", group: "People", section: "characters", icon: "user", accent: "teal", fields: [
    text("Pronouns"), one("Species or people", "species", ["species"]), one("Homeworld", "homeworld", ["world", "moon", "station"]), text("Occupation"),
    many("Member of", "member_of", ["faction", "house", "order"]), many("Abilities", "has_ability", ["ability"]), long("Voice"), text("Casting"), { label: "Secret", kind: "long", secret: true },
  ], sections: ["Overview", "Appearance", "History", "Arc"] },
  { key: "species", name: "Species or people", plural: "Species and peoples", group: "People", section: "peoples", icon: "users", accent: "teal", fields: [many("Homeworlds", "homeworld", ["world", "moon"]), text("Lifespan"), text("Physiology")], sections: ["Overview", "Physiology", "Customs", "Naming"] },
  { key: "order", name: "Calling or order", plural: "Callings and orders", group: "People", section: "peoples", icon: "handshake", accent: "brass", fields: [text("Training"), text("Ranks"), text("Tools")] },
  { key: "creature", map: { kind: "swarm", size: 1.5, color: "violet", glow: 0.8 }, name: "Creature", group: "People", section: "peoples", icon: "bird", accent: "violet", fields: [many("Habitat", "located_in", places), text("Size"), text("Diet"), pick("Danger", "Harmless", "Wary", "Dangerous", "Deadly"), text("Sound")] },
  { key: "faction", name: "Faction", group: "People", section: "peoples", icon: "flag", accent: "ember", fields: [text("Goals"), many("Leaders", "leads", ["character"], true), one("Based in", "located_in", places), many("Allies", "ally_of", ["faction", "house"]), many("Enemies", "enemy_of", ["faction", "house"])] },
  { key: "house", name: "House or family", plural: "Houses and families", group: "People", section: "peoples", icon: "shield", accent: "ember", fields: [many("Head", "leads", ["character"], true), one("Seat", "located_in", places), text("Words")] },
  { key: "culture", name: "Culture", group: "People", section: "peoples", icon: "mask", accent: "violet", fields: [many("Found on", "located_in", places), many("Languages", "speaks", ["language"])], sections: ["Overview", "Customs", "Beliefs", "Food and dress", "Art", "Naming"] },
  { key: "language", name: "Language", group: "People", section: "peoples", icon: "translate", accent: "pale", layout: "language", sections: ["Overview", "Sounds", "Naming rules"] },
  // Inside a language
  { ...part("word", "Word", "quotes", "pale", [keyed("sound", text("Pronunciation")), keyed("speech", pick("Part of speech", "Noun", "Verb", "Adjective", "Adverb", "Pronoun", "Preposition", "Conjunction", "Number", "Particle", "Name")), keyed("root", many("Root", "comes_from", ["word"])), keyed("notes", long("Notes"))]), since: 5, group: "Inside a language" },
  { ...part("phrase", "Phrase", "chat", "pale", [keyed("sound", text("Pronunciation")), keyed("literal", text("Word for word")), keyed("used", long("When it’s said"))]), since: 5, group: "Inside a language" },
  { key: "religion", name: "Religion or faith", plural: "Religions and faiths", group: "People", section: "peoples", icon: "flame", accent: "brass", fields: [text("Reveres"), many("Holy sites", "located_in", places)], sections: ["Beliefs", "Origin", "Rites and holy days", "Clergy", "Schisms"] },
  // Lore
  { key: "mechanism", name: "System", group: "Lore", section: "universe", icon: "gear", accent: "brass", sections: ["Overview", "How it works", "Limits", "What it costs"] },
  { key: "rule", name: "Rule", group: "Lore", section: "universe", icon: "infinity", accent: "violet", fields: [text("Subject"), long("Consequences"), long("Exceptions")] },
  { key: "law", name: "Law", group: "Lore", section: "universe", icon: "scales", accent: "ember", fields: [one("Decreed by", "decreed_by", ["faction", "house", "character"]), many("Holds in", "holds_in", places), text("Penalty")] },
  { key: "term", name: "Term", group: "Lore", section: "lore", icon: "quotes", accent: "pale" },
  { key: "ability", name: "Ability or power", plural: "Abilities and powers", group: "Lore", section: "lore", icon: "lightning", accent: "violet", fields: [text("How it’s learned"), text("Cost and limits"), many("Rests on", "rests_on", ["rule"])] },
  { key: "item", name: "Item or technology", plural: "Items and technology", group: "Lore", section: "lore", icon: "cube", accent: "ember", fields: [many("Made by", "made_by", ["character", "faction", "house", "species"]), one("Found in", "located_in", places)] },
  { key: "ship", map: { kind: "ship", size: 0.5, color: "pale", glow: 0.5, hull: "hauler" }, name: "Ship", group: "Lore", section: "lore", icon: "rocket", accent: "pale", fields: [
    keyed("role", pick("Role", "Shuttle", "Cargo hauler", "Ferry", "Courier", "Warship", "Survey ship", "Private yacht")), one("Class", "ship_class", ["ship_class"]), keyed("home", one("Home port", "located_in", places)),
    keyed("owner", many("Owner", "owns", ["faction", "house", "character"], true)), text("Capacity"), text("Fate"),
  ] },
  { key: "ship_class", name: "Ship class", plural: "Ship classes", group: "Lore", section: "lore", icon: "blueprint", accent: "pale", fields: [text("Length"), text("Crew"), text("Cargo"), many("Made by", "made_by", ["faction", "house", "character"])] },
  { key: "line", name: "Line", group: "Lore", section: "lore", icon: "path", accent: "teal", fields: [
    keyed("stops", many("Stops", "calls_at", ["world", "moon", "station", "gate"])), text("Runs every"),
    keyed("route", pick("Route", "There and back", "In a loop"), 3), keyed("legs", text("Days for each leg"), 3), keyed("every", { label: "Days between departures", kind: "number" }, 3), keyed("ships", many("Ships on it", "serves", ["ship"], true), 3),
    text("Carries"), many("Run by", "owns", ["faction", "house", "character"], true), text("Fares"),
  ] },
  { since: 3, key: "journey", name: "Journey", group: "Lore", section: "lore", icon: "compass", accent: "pale", fields: [keyed("who", many("Who travels", "travels", ["character", "ship"], true)), text("Carrying"), text("Purpose")] },
  { key: "event", map: { kind: "beacon", size: 0.4, color: "ember", glow: 1 }, name: "Event", group: "Lore", section: "lore", icon: "hourglass", accent: "ember", fields: [many("Where", "located_in", places), many("Causes", "causes", ["event"])] },
  { key: "era", name: "Era", group: "Lore", section: "lore", icon: "hourglass", accent: "brass" },
  // Story
  { key: "piece", name: "Content piece", group: "Story", section: "stories", icon: "book", accent: "brass", face: "reading", layout: "piece", fields: [
    keyed("medium", pick("Medium", ...Object.keys(starterWorkspaces))),
    keyed("status", pick("Stage", "Idea", "Outline", "Drafting", "Revising", "Done", "Released"), 2),
    keyed("release", { label: "Release date", kind: "when" }, 2), keyed("phase", one("Phase", "part_of", ["phase"]), 2),
    keyed("series", one("Series", "part_of", ["series"])), keyed("settings", many("Settings", "set_in", places)), keyed("cast", many("Cast", "appears_in", ["character"], true)), keyed("sequel", one("Sequel to", "sequel_to", ["piece"])),
    keyed("logline", long("Logline")), keyed("pitch", long("Pitch"), 2), keyed("headliner", { label: "Headliner", kind: "boolean" }, 2), style, keyed("research", many("Research", "related", ["research"]), 2),
    keyed("word_target", number("Word target"), 4), keyed("daily_target", number("Words a day"), 4), keyed("deadline", { label: "Finish by", kind: "date" }, 4),
  ] },
  { key: "series", name: "Series", plural: "Series", group: "Story", section: "stories", icon: "books", accent: "brass", face: "reading", fields: [style] },
  { key: "phase", name: "Phase", group: "Story", section: "stories", icon: "stack", accent: "violet", face: "reading", fields: [keyed("opens", { label: "Opens", kind: "when" }, 2), keyed("closes", { label: "Closes", kind: "when" }, 2)] },
  { since: 2, key: "convergence", name: "Convergence", group: "Story", section: "stories", icon: "sparkle", accent: "ember", face: "reading", fields: [keyed("pieces", many("Pieces", "part_of", ["piece"], true))] },
  { key: "thread", name: "Plot thread", group: "Story", section: "stories", icon: "path", accent: "teal", face: "reading" },
  { key: "reveal", name: "Reveal", group: "Story", section: "stories", icon: "eye", accent: "ember", face: "reading", fields: [keyed("hides", many("Hides until it’s out", "hides", []), 6)] },
  { key: "scene_idea", name: "Scene idea", group: "Story", section: "stories", icon: "film", accent: "pale", face: "reading", fields: [one("Might belong to", "part_of", ["piece"])] },
  { since: 4, key: "motif", name: "Motif", group: "Story", section: "stories", icon: "music", accent: "violet", face: "reading", fields: [many("Stands for", "related", [])] },
  // Inside a piece. Kept out of the section lists, because each belongs to something.
  part("chapter", "Chapter", "book", "brass", [keyed("word_target", number("Word target"))]),
  part("scene", "Scene", "feather", "pale", [keyed("pov", one("Point of view", "seen_through", ["character"])), keyed("place", one("Place", "set_in", places)), keyed("goal", long("Goal")), keyed("word_target", number("Word target"))]),
  part("draft", "Draft", "scroll", "brass"),
  part("season", "Season", "stack", "violet"),
  part("episode", "Episode", "film", "pale", [keyed("logline", long("Logline"))]),
  part("beat_card", "Beat card", "note", "teal", [keyed("act", pick("Act", "Act one", "Act two", "Act three"))]),
  part("shot", "Shot", "camera", "pale", [keyed("scene", text("Scene")), keyed("size", pick("Size", "Extreme wide", "Wide", "Full", "Medium", "Close-up", "Extreme close-up", "Insert")), keyed("angle", pick("Angle", "Eye level", "Low", "High", "Overhead", "Dutch", "Point of view")), keyed("move", pick("Movement", "Still", "Pan", "Tilt", "Push in", "Pull out", "Tracking", "Handheld", "Crane")), keyed("seconds", number("Seconds")), keyed("sound", text("Sound"))]),
  part("card", "Card", "stack", "violet", [keyed("cost", text("Cost")), keyed("kind", pick("Kind", "Character", "Place", "Item", "Event", "Action")), keyed("rules", long("Rules text")), keyed("flavor", long("Flavor text")), keyed("rarity", pick("Rarity", "Common", "Uncommon", "Rare", "Mythic")), keyed("number", text("Set number")), keyed("copies", number("Copies")), keyed("keywords", many("Keywords", "uses", ["keyword"])), keyed("shows", many("Shows", "shows", [])), keyed("balance", long("Balance notes"))]),
  part("keyword", "Keyword", "tag", "teal", [keyed("rules", long("What it does"))]),
  part("component", "Component", "cube", "ember", [keyed("quantity", number("Quantity")), keyed("kind", pick("Kind", "Board", "Cards", "Tokens", "Dice", "Pieces", "Tiles", "Rulebook", "Box")), keyed("size", text("Size and material"))]),
  part("playtest", "Playtest", "gamepad", "pale", [keyed("date", { label: "Played on", kind: "date" }), keyed("players", text("Players")), keyed("result", long("Result")), keyed("changes", long("What to change"))]),
  part("section", "Section", "scroll", "faint"),
  part("mechanic", "Mechanic", "gear", "teal", [keyed("purpose", long("What it’s for"))]),
  part("area", "Area or level", "map", "pale", [keyed("place", one("In the world", "set_in", places)), keyed("goal", long("What the player does"))], "Areas and levels"),
  part("quest", "Quest", "flag", "ember", [keyed("giver", one("Given by", "related", ["character"])), keyed("where", many("Where", "set_in", ["area", ...places])), keyed("goal", long("Goal")), keyed("reward", text("Reward"))]),
  part("clue", "Clue", "puzzle", "ember", [keyed("hidden_in", many("Hidden in", "hidden_in", [])), keyed("spot", text("Exactly where")), keyed("solution", { label: "Solution", kind: "long", secret: true }), keyed("unlocks", many("Unlocks", "unlocks", ["clue"])), keyed("reveal", one("Leads to", "reveals", ["reveal"]))]),
  part("web_page", "Web page", "globe", "pale", [keyed("path", text("Address")), keyed("shows", many("Shows", "shows", []))]),
  part("reference_sheet", "Reference sheet", "palette", "teal", [keyed("features", long("Distinguishing features")), keyed("prompt", long("Prompt wording")), keyed("avoid", long("What to avoid"))]),
  // Workshop
  { since: 4, key: "style_guide", name: "Style guide", group: "Workshop", section: "workshop", icon: "palette", accent: "brass", face: "reading", layout: "style", fields: [keyed("mood", long("Mood")), keyed("lighting", long("Lighting")), keyed("prompt", long("Prompt wording")), keyed("avoid", long("What to avoid"))] },
  { since: 7, key: "board", name: "Idea board", group: "Workshop", section: "workshop", icon: "strategy", accent: "violet", face: "reading", layout: "board" },
  { key: "brainstorm", name: "Brainstorm", group: "Workshop", section: "workshop", icon: "lightbulb", accent: "violet", face: "reading" },
  { key: "inbox", name: "Inbox note", group: "Workshop", section: "workshop", icon: "tray", accent: "faint", face: "reading" },
  { key: "research", name: "Research note", group: "Workshop", section: "workshop", icon: "archive", accent: "faint", face: "reading", fields: [text("Source")] },
  { key: "asset", name: "Asset", group: "Workshop", section: "workshop", icon: "image", accent: "faint", face: "reading", layout: "asset" },
  { key: "creator", name: "Creator", group: "Workshop", section: "workshop", icon: "palette", accent: "teal", face: "reading", fields: [text("Role"), text("Contact"), text("Portfolio"), text("Rates")] },
];

/** Path styles a new map starts with. */
export const starterStyles: (PathLook & { name: string })[] = [
  { name: "Chordway", color: "brass", width: 0.16, dash: 0, gap: 0, glow: 0.8, flow: 0.6, marker: "spark" },
  { name: "Spur", color: "brass", width: 0.08, dash: 0, gap: 0, glow: 0.4, flow: 0, marker: "none" },
  { name: "Ghost lane", color: "faint", width: 0.08, dash: 0.3, gap: 0.6, glow: 0.2, flow: 0, marker: "none" },
  { name: "Raw Interval route", color: "ember", width: 0.08, dash: 0.8, gap: 0.5, glow: 0.4, flow: 0, marker: "none" },
  { name: "Hedge gate route", color: "teal", width: 0.08, dash: 0.2, gap: 0.3, glow: 0.4, flow: 0, marker: "none" },
  { name: "Secret chord", color: "violet", width: 0.1, dash: 1.4, gap: 0.8, glow: 0.8, flow: 0.3, marker: "none" },
  { name: "Kestrel route", color: "danger", width: 0.1, dash: 0.6, gap: 0.3, glow: 0.5, flow: 0.8, marker: "ship" },
  { name: "Songwhale migration", color: "pale", width: 0.24, dash: 0, gap: 0, glow: 1, flow: 0.2, marker: "creature" },
];

import type { Times } from "./calendar";
import type { Board } from "./board";
import type { Drawing } from "./chart";
import type { Doc } from "./doc";
import type { Work, Workspace } from "./work";

export const canons = ["Brainstorm", "Draft", "Canon", "Retired"] as const;
export type Canon = (typeof canons)[number];

export const fieldKinds = {
  text: "Text", long: "Long text", number: "Number", date: "Date", when: "Rough date", choice: "Choice", boolean: "Yes or no",
  link: "Link to an entry", links: "List of links", image: "Image", color: "Color",
} as const;
export type FieldKind = keyof typeof fieldKinds;
export const isLinkKind = (kind: FieldKind) => kind === "link" || kind === "links";
export type FieldOptions = { choices?: string[]; typeIds?: string[]; relationTypeId?: string; inverse?: boolean; /** For the medium: how each choice is written */ workspaces?: Record<string, Workspace> };

export const flagKinds = { work: "Needs work", question: "Open question", check: "Check facts", idea: "Idea" } as const;
export type FlagKind = keyof typeof flagKinds;
export const flagPlaces = ["text", "field", "entry", "map"] as const;
export type FlagPlace = (typeof flagPlaces)[number];

export type LinkOrigin = "mention" | "field" | "manual" | "beat" | "stop" | "part" | "pick" | "pin";
export const credits = { me: "Made by me", ai: "Made with an AI tool", creator: "Made by a creator" } as const;
export type CreditKind = keyof typeof credits;

/** One saved state of an entry. Holds link fields too, so restoring brings those back. */
export type Snapshot = {
  title: string; aliases: string[]; summary: string; body: Doc | null; fields: Record<string, unknown>;
  authorNotes: string; canon: Canon; typeId: string; links: Record<string, string[]>;
  /** Missing from versions saved before pages had dates. */
  times?: Times;
  /** Missing from versions saved before workspaces. */
  work?: Work;
  /** Only for 2D maps. */
  drawing?: Drawing;
  board?: Board;
};

export type ViewFilters = { q?: string; type?: string[]; tag?: string[]; canon?: Canon[]; linksTo?: string; section?: string; sort?: "recent" | "title" };

/** Relations the tool itself relies on. They can be renamed, but not removed. */
export const FIXED_RELATIONS = ["mentions", "related", "part_of", "appears_in", "set_in", "sequel_to", "located_in", "orbits", "unfolds_in", "hinted_in", "revealed_in", "worked_on", "travels", "calls_at", "gathers", "shows", "map_of", "parent_of", "married_to", "heir_to", "leads"];

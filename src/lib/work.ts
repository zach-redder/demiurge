/** What a piece's workspace is made of. Which medium opens which workspace is the owner's data; this only says what each workspace can do. */
export const workspaces = {
  manuscript: "Manuscript", page: "Single page", screenplay: "Screenplay", show: "Show", video: "Video", comic: "Comic", cards: "Card game", board: "Board game", game: "Video game",
  song: "Song or score", poem: "Poem", puzzle: "Puzzle", art: "Art and prints", handbook: "Handbook", site: "Website", map: "Map",
} as const;
export type Workspace = keyof typeof workspaces;
export const isWorkspace = (v: unknown): v is Workspace => typeof v === "string" && v in workspaces;

/** How the starting mediums are written. Copied into the Medium fact once, and the owner's from then on. */
export const starterWorkspaces: Record<string, Workspace> = {
  Novel: "manuscript", Novella: "manuscript", "Short story": "manuscript", "Flash fiction": "page", Film: "screenplay", "Short film": "screenplay", "TV show": "show", "YouTube video": "video", "Short video": "video",
  Comic: "comic", Manga: "comic", "Card game": "cards", "Board game": "board", "Video game": "game", Song: "song", Score: "song", Poem: "poem", ARG: "puzzle", Puzzle: "puzzle", Map: "map", "Art print": "art", Artbook: "art", Sketchbook: "art", Handbook: "handbook", Guidebook: "handbook", Website: "site",
};

/** Which workspace a piece opens: its own choice, or its medium’s. */
export function workspaceOf(type: { fields: { id: string; key: string | null; options: { workspaces?: Record<string, string> } }[] } | undefined, piece: { fields: Record<string, unknown>; work?: Work }): Workspace {
  const own = piece.work?.workspace, medium = type?.fields.find((f) => f.key === "medium"), theirs = medium?.options.workspaces?.[String(piece.fields[medium.id] ?? "")];
  return isWorkspace(own) ? own : isWorkspace(theirs) ? theirs : "page";
}

/** The kinds of line a script is made of, and what the keys do between them. */
export type LineKind = "heading" | "action" | "character" | "parenthetical" | "dialogue" | "transition" | "page" | "panel" | "caption" | "sound" | "section" | "lyric" | "text";
export type ScriptMode = "screenplay" | "comic" | "lyrics" | "columns" | "verse" | "prose";
type Kind = { label: string; /** The next line after Enter */ enter: LineKind; /** What Tab turns it into */ tab: LineKind; hint: string };
export const lineKinds: Partial<Record<ScriptMode, Partial<Record<LineKind, Kind>>>> = {
  screenplay: {
    heading: { label: "Scene heading", enter: "action", tab: "action", hint: "INT. or EXT., place, time" }, action: { label: "Action", enter: "action", tab: "character", hint: "What we see" },
    character: { label: "Character", enter: "dialogue", tab: "transition", hint: "Who speaks" }, parenthetical: { label: "Parenthetical", enter: "dialogue", tab: "dialogue", hint: "How" },
    dialogue: { label: "Dialogue", enter: "character", tab: "parenthetical", hint: "What they say" }, transition: { label: "Transition", enter: "heading", tab: "heading", hint: "CUT TO:" },
  },
  comic: {
    page: { label: "Page", enter: "panel", tab: "panel", hint: "What this page does" }, panel: { label: "Panel", enter: "panel", tab: "caption", hint: "What the panel shows" }, caption: { label: "Caption", enter: "character", tab: "character", hint: "Narration" },
    character: { label: "Character", enter: "dialogue", tab: "sound", hint: "Who speaks" }, dialogue: { label: "Dialogue", enter: "character", tab: "panel", hint: "What they say" }, sound: { label: "Sound effect", enter: "panel", tab: "page", hint: "KRAK" },
  },
  lyrics: { section: { label: "Section", enter: "lyric", tab: "lyric", hint: "Verse, chorus, bridge" }, lyric: { label: "Line", enter: "lyric", tab: "section", hint: "A line to sing" } },
};
export const modeOf: Partial<Record<Workspace, ScriptMode>> = { page: "prose", screenplay: "screenplay", show: "screenplay", video: "columns", comic: "comic", song: "lyrics", poem: "verse" };

/** Lists of gathered pages and files, by the workspace that shows them. */
export const slots = ["gallery", "recording", "motif", "chapter", "thumbnail", "setup", "map", "approved", "example"] as const;
export type Slot = (typeof slots)[number];

export const cardFrames = { engraved: "Engraved", window: "Window", ledger: "Ledger", sigil: "Sigil" } as const;
export type CardFrame = keyof typeof cardFrames;

/** A workspace's own settings, kept with the page so history covers them. */
export type Work = Partial<{
  /** Card game */ frame: CardFrame;
  /** Comic */ reading: "ltr" | "rtl";
  /** Video */ titles: { id: string; text: string; chosen: boolean }[]; checklist: { id: string; text: string; done: boolean }[];
  /** Poem */ constraint: string;
  /** Style guide and reference sheets */ palette: { id: string; name: string; hex: string }[];
  /** Overrides the medium's workspace for this piece */ workspace: Workspace;
  /** Map */ mapView: string;
  /** Handbook */ cover: { subtitle: string; byline: string };
}>;

/** What can sit inside what, by type key. The first is what "Add" makes. */
export const partsIn: Record<string, string[]> = {
  "piece:manuscript": ["chapter", "scene"], chapter: ["scene"], "piece:show": ["season", "episode"], season: ["episode"], "piece:site": ["web_page"], web_page: ["web_page"], language: ["word", "phrase"], "piece:board": ["section"], "piece:game": ["section"], section: ["section"],
};
export const PART = "part";
/** Types a new page can have. Files and parts of pieces are made elsewhere. */
export const standsAlone = (t: { key: string | null; layout: string }) => t.key !== "asset" && t.layout !== PART;
/** What can have a look of its own: anything in the world itself, and the style guide. */
export const hasLook = (t: { key: string | null; layout: string; section: string } | undefined) => Boolean(t && standsAlone(t) && (t.layout === "style" || !["stories", "workshop"].includes(t.section)));
export const isPart = (t: { layout: string } | undefined) => t?.layout === PART;

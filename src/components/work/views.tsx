"use client";

import type { ReactNode } from "react";
import type { Workspace } from "@/lib/work";
import { PartNotice, PartText } from "./part-text";
import { Board, ReadThrough, Target, Write } from "./manuscript";
import { ProgressView } from "./progress";
import { useFacts, useWork } from "./context";
import type { WorkPart } from "@/server/world/work";
import { HandbookContents, HandbookPreview, MapProduct } from "./book";
import { Balance, CardDesigner, SetList } from "./cards";
import { ComicPages } from "./comic";
import { Lexicon } from "./lexicon";
import { LookView } from "./look";
import { Checklist, TitlesAndThumbnails } from "./lists";
import { Lanes, Parts, PartTable, Storyboard } from "./parts";
import { Pages, Pictures, Recordings } from "./picks";
import { SolveOrder } from "./puzzle";
import { Drafts, VerseHelp } from "./script";
import { ArcBoard } from "./show";

export type View = { value: string; label: string; show: () => ReactNode };
const progress: View = { value: "progress", label: "Progress", show: () => <ProgressView /> };

/** The piece's own text, for work that is one page long. */
function Page() {
  const { root } = useWork(), { number, title } = useFacts();
  return <div className="mx-auto max-w-measure"><PartNotice id={root.id} /><PartText id={root.id} label={`Text of ${title(root)}`} placeholder="Write, or type [[ to link a page" /><div className="mt-8 w-menu"><Target words={root.words} target={number(root, "word_target")} /></div></div>;
}
const page: View[] = [{ value: "write", label: "Write", show: () => <Page /> }, progress];

const shots: View[] = [{ value: "shots", label: "Shots", show: () => <Parts type="shot" picture summary="What we see" empty="One line for each time the camera moves. Size, angle and movement are there when you need them." rowNote={(p) => <ShotNote part={p} />} /> }, { value: "shot-list", label: "Shot list", show: () => <PartTable type="shot" open="shots" columns={["scene", "size", "angle", "move", "seconds", "sound"]} empty="Every shot as a row to edit, for the day of filming." /> }];
const storyboard: View = { value: "storyboard", label: "Storyboard", show: () => <Storyboard /> };
function ShotNote({ part }: { part: WorkPart }) { const { text } = useFacts(); return <>{[text(part, "scene"), text(part, "size")].filter(Boolean).join(", ")}</>; }
/** The show's own text: what stays true in every episode. */
function Bible() { const { root } = useWork(); return <div className="mx-auto max-w-measure"><PartNotice id={root.id} /><PartText id={root.id} label="Show bible" placeholder="The premise, the rules, the tone. What every episode can count on." /></div>; }
function Gallery() { const { root } = useWork(); return <Pictures wide sourceId={root.id} slot="gallery" words={{ title: "Nothing hung yet", empty: "Choose pictures from the library or upload new ones, then put them in order.", note: "Caption", spot: "Print size and paper", add: "Add pictures" }} />; }
function Setup() { const { root } = useWork(); return <Pictures wide sourceId={root.id} slot="setup" words={{ title: "No setup pictures yet", empty: "Photos or drawings of the table, ready to play, one for each number of players.", note: "What it shows", spot: "Players", add: "Add pictures" }} />; }

const all: Record<Workspace, View[]> = {
  manuscript: [{ value: "write", label: "Write", show: () => <Write binder="Chapters and scenes" /> }, { value: "read", label: "Read through", show: () => <ReadThrough /> }, { value: "board", label: "Board", show: () => <Board columns="chapter" cards="scene" /> }, progress],
  page,
  screenplay: [{ value: "script", label: "Script", show: () => <Drafts mode="screenplay" noun="script" /> }, { value: "beats", label: "Beats", show: () => <Lanes type="beat_card" by="act" summary="What turns" empty="Put the story’s turns on cards and move them between acts until it holds." /> }, ...shots, storyboard],
  show: [{ value: "episodes", label: "Episodes", show: () => <Write mode="screenplay" binder="Seasons and episodes" empty="Add a season, then its episodes. Each episode has its own script." /> }, { value: "bible", label: "Show bible", show: () => <Bible /> }, { value: "arcs", label: "Arc board", show: () => <ArcBoard /> }, ...shots, storyboard],
  video: [{ value: "script", label: "Script", show: () => <Drafts mode="columns" noun="script" /> }, ...shots, storyboard, { value: "titles", label: "Titles and thumbnails", show: () => <TitlesAndThumbnails /> }, { value: "checklist", label: "Checklist", show: () => <Checklist /> }],
  comic: [{ value: "script", label: "Script", show: () => <Drafts mode="comic" noun="script" /> }, { value: "pages", label: "Pages", show: () => <ComicPages /> }],
  cards: [{ value: "designer", label: "Designer", show: () => <CardDesigner /> }, { value: "set", label: "Set list", show: () => <SetList /> }, { value: "keywords", label: "Keywords", show: () => <Parts type="keyword" empty="Write a rule once, name it, and use the name on every card." /> }, { value: "balance", label: "Balance", show: () => <Balance /> }],
  board: [{ value: "components", label: "Components", show: () => <PartTable type="component" open="component" columns={["quantity", "kind", "size"]} empty="Everything in the box, with how many and how big." /> }, { value: "component", label: "Pieces", show: () => <Parts type="component" picture empty="Everything in the box, one at a time, with a picture." /> }, { value: "rules", label: "Rules", show: () => <Write binder="Rules" placeholder="How this part of the game works" empty="Write the rulebook in sections: goal, setup, a turn, the end." /> }, { value: "setup", label: "Setup", show: () => <Setup /> }, { value: "playtests", label: "Playtests", show: () => <Parts type="playtest" text="Notes from the table" empty="After each game, note who played, what happened and what to change." /> }],
  game: [{ value: "design", label: "Design", show: () => <Write binder="Design document" placeholder="What this part of the game is for, and how it works" empty="Start with the pillars and the core loop, then add a section for whatever needs deciding." /> }, { value: "mechanics", label: "Mechanics", show: () => <Parts type="mechanic" picture text="How it works, step by step" empty="One page for each thing the player can do." /> }, { value: "areas", label: "Areas", show: () => <Parts type="area" picture text="What’s here, and what happens" empty="Each level or region, tied to its place in the world." /> }, { value: "quests", label: "Quests", show: () => <Parts type="quest" text="How it goes" empty="Who asks, what for, where, and what they give for it." /> }],
  song: [{ value: "lyrics", label: "Lyrics", show: () => <Drafts mode="lyrics" noun="lyrics" /> }, { value: "motifs", label: "Motifs", show: () => <div className="mx-auto max-w-focus"><Pages slot="motif" types={["motif"]} icon="music" words={{ title: "No motifs yet", empty: "A motif is a page of its own, so every piece that uses it is listed there.", note: "How it’s used here", add: "Add a motif" }} /></div> }, { value: "recordings", label: "Recordings", show: () => <Recordings /> }],
  poem: [{ value: "verse", label: "Verse", show: () => <Drafts mode="verse" noun="verse" side={({ editor }) => <VerseHelp editor={editor} />} /> }],
  puzzle: [{ value: "clues", label: "Clues", show: () => <Parts type="clue" picture text="The clue itself, as the solver finds it" empty="Each clue has a hiding place, a solution, and something it unlocks." /> }, { value: "order", label: "Solve order", show: () => <SolveOrder /> }],
  art: [{ value: "gallery", label: "Gallery", show: () => <Gallery /> }, { value: "text", label: "Text", show: () => <Page /> }],
  handbook: [{ value: "contents", label: "Contents", show: () => <HandbookContents /> }, { value: "preview", label: "Preview", show: () => <HandbookPreview /> }],
  site: [{ value: "pages", label: "Pages", show: () => <Write binder="Pages" placeholder="What this page says and does" empty="Add a page for each address, and put pages inside each other to show the structure." /> }, { value: "text", label: "Notes", show: () => <Page /> }],
  map: [{ value: "map", label: "Map", show: () => <MapProduct /> }, { value: "text", label: "Notes", show: () => <Page /> }],
};
/** For pages that are not pieces: the style guide, or a page’s reference sheet */
export const lookViews: View[] = [{ value: "look", label: "Look", show: () => <LookView /> }];
/** A language is its words and phrases first. */
export const languageViews: View[] = [{ value: "words", label: "Lexicon", show: () => <Lexicon key="word" kind="word" /> }, { value: "phrases", label: "Phrasebook", show: () => <Lexicon key="phrase" kind="phrase" /> }, ...lookViews];
export const viewsOf = (kind: Workspace): View[] => all[kind];

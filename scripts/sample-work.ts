import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { docOf, paragraph, type Doc } from "@/lib/doc";
import { localDay } from "@/lib/autosave";
import { addDays } from "@/lib/progress";
import type { LineKind, Work } from "@/lib/work";
import { entries, writingDays } from "@/server/db/schema";
import { addBeat } from "@/server/world/stories";
import { getEntry, saveEntry, setLinkField } from "@/server/world/entries";
import type { EntryType, Tx } from "@/server/world/universe";
import { changeWork } from "@/server/world/work";
import type { WorkChange } from "@/server/world/work-schemas";

const line = (kind: LineKind, text = ""): Doc => ({ type: "line", attrs: { kind, layout: null }, ...(text ? { content: [{ type: "text", text }] } : {}) });
/** "heading: INT. KILN" and so on, one line each */
const script = (...lines: string[]) => docOf(...lines.map((l) => { const [, kind, text] = /^(\w+): ?(.*)$/.exec(l)!; return line(kind as LineKind, text); }));
const verse = (...lines: string[]) => docOf(...lines.map((l) => line("text", l)));
const cues = (...rows: [string, string][]) => docOf(...rows.map(([seen, heard]): Doc => ({ type: "cue", content: [{ type: "seen", content: [{ type: "text", text: seen }] }, { type: "heard", content: [{ type: "text", text: heard }] }] })));
const prose = (...p: string[]) => docOf(...p.map(paragraph));

type Part = { type: string; title: string; summary?: string; body?: Doc; facts?: Record<string, string | number>; to?: Record<string, string[]>; parts?: Part[] };

/** What the sample pieces are made of. All of it invented for this file. */
const work: { piece: string; work?: Work; facts?: Record<string, string | number>; body?: Doc; parts?: Part[] }[] = [
  { piece: "The Warden of Cinderwick", facts: { word_target: 90000, daily_target: 500 }, parts: [
    { type: "chapter", title: "Ash in the Coat", summary: "Ilse has the post and nobody else wants it.", parts: [
      { type: "scene", title: "Counting the kilns", summary: "Ilse wakes before the bell and knows one fire is wrong.", facts: { goal: "Find out which kiln is failing", word_target: 1200 }, to: { pov: ["Ilse Varnholt"], place: ["Cinderwick"] }, body: prose("Ilse woke before the bell and counted the kilns by their breath. Four, then five. The sixth came late, and she lay still until it did.", "Nobody had told her that a town could cough. Tamsin had told her everything else, twice, and then had gone to live at the far end of the causeway where she could not be asked.") },
      { type: "scene", title: "A visitor with clean boots", summary: "Corin offers sand at half the price.", facts: { goal: "Send him away" }, to: { pov: ["Ilse Varnholt"] }, body: prose("The man at the gate had crossed forty miles of peat and his boots were clean.", "“Warden,” he said, and looked past her for somebody older.") } ] },
    { type: "chapter", title: "What the Marsh Owes", parts: [
      { type: "scene", title: "Tamsin says no", summary: "She will not come back, and she will not say why.", to: { pov: ["Tamsin Orrel"], place: ["Harrowmere"] }, body: prose("Tamsin had salted the step that morning, so she heard the girl fall before she heard her knock.") },
      { type: "scene", title: "Under the floor", summary: "The sound again, closer.", to: { place: ["Cinderwick"] } } ] },
    { type: "scene", title: "The last bell", summary: "Somewhere near the end. No chapter yet." } ] },
  { piece: "Peat", work: { constraint: "Three beats a line, and the kiln is never named." }, parts: [{ type: "draft", title: "Second draft", body: verse("Put your hand to the ground.", "    It is warm, and it is not", "        for you.", "", "Even so the marsh keeps", "    a place the shape of a hand,", "        and waits,", "", "and is patient, and burns.") }] },
  { piece: "Raft Season", parts: [
    { type: "draft", title: "First draft", body: script("heading: EXT. RAFT CITY - DAWN", "action: Four hundred boats, lashed together, breathing with the swell. ILSE, sixty now, walks the seams between them.", "character: ILSE", "parenthetical: to nobody", "dialogue: You’re late again.", "action: Under the planks, something knocks twice.", "transition: CUT TO:", "heading: INT. NET LOFT - DAY", "action: Wet rope to the rafters. A GIRL sorts floats by color and pretends not to listen.", "character: GIRL", "dialogue: My mother says you talk to the water.", "character: ILSE", "dialogue: Your mother talks to it too. She just calls it swearing.") },
    { type: "beat_card", title: "The knock", summary: "She hears it again after forty years.", facts: { act: "Act one" } }, { type: "beat_card", title: "The nets come up empty", summary: "The city votes to move.", facts: { act: "Act two" } }, { type: "beat_card", title: "She goes down", summary: "Alone, with the bell.", facts: { act: "Act three" } },
    { type: "shot", title: "The seams", summary: "Her feet, stepping boat to boat.", facts: { scene: "Raft city", size: "Close-up", move: "Tracking", seconds: 9, sound: "Rope, water" } }, { type: "shot", title: "All of it", summary: "The city from above, moving like one animal.", facts: { scene: "Raft city", size: "Extreme wide", angle: "Overhead", seconds: 6 } } ] },
  { piece: "Marshlight Radio One", work: { titles: [{ id: randomUUID(), text: "The station that only one person hears", chosen: true }, { id: randomUUID(), text: "I called a dead radio station", chosen: false }], checklist: [{ id: randomUUID(), text: "Script is final", done: true }, { id: randomUUID(), text: "Captions are checked", done: false }] }, parts: [{ type: "draft", title: "Broadcast draft", body: cues(["Black. A dial lights up.", "Static, then a breath."], ["A hand on the dial, turning slowly.", "Good evening to the marsh, and to whoever is still awake on it."], ["Rain on a window.", "We have one letter tonight. We always have one letter."]) }] },
  { piece: "What the Heron Saw", parts: [{ type: "draft", title: "Script", body: script("page: The marsh, before anyone", "panel: Ice to the horizon. One heron, very small.", "page: The town arrives", "panel: A line of carts.", "panel: The heron turns its head.", "caption: They came looking for somewhere warm.", "panel: Smoke, the first of it.", "sound: KRAK", "page: Warden", "panel: Ilse, nineteen, at the kiln door.", "character: ILSE", "dialogue: Is that bird always there?", "panel: Tamsin does not look round.", "character: TAMSIN", "dialogue: It thinks the same of you.", "panel: The heron.", "panel: The heron, closer.") }] },
  { piece: "Bellwater", parts: [{ type: "draft", title: "Words for the third movement", body: script("section: Verse", "lyric: Ring it low and ring it under", "lyric: Ring it where the ice is thin", "section: Chorus", "lyric: Nobody up here will wonder", "lyric: Something down there lets it in") }] },
  { piece: "Sand Table", parts: [
    { type: "component", title: "Quarrel board", facts: { quantity: 1, kind: "Board", size: "50 by 50 cm, folds in four" } }, { type: "component", title: "Sand cubes", facts: { quantity: 80, kind: "Tokens", size: "8 mm, wood" } }, { type: "component", title: "Bell", facts: { quantity: 1, kind: "Pieces", size: "Brass, and it rings" } },
    { type: "section", title: "The goal", body: prose("Hold more sand than anyone when the bell rings for the third time.") }, { type: "section", title: "A turn", body: prose("Take a cart, move it, then say what you are owed.") },
    { type: "playtest", title: "First table", facts: { date: "2026-03-02", players: "Four, two of them new", result: "Ran forty minutes too long.", changes: "Fewer carts. Ring the bell sooner." } } ] },
  { piece: "Wick and Weather", work: { frame: "engraved" }, parts: [
    { type: "keyword", title: "Banked", facts: { rules: "Stays lit through the next night." } },
    { type: "card", title: "Night Warden", facts: { cost: "3", kind: "Character", rules: "When a fire would go out, you may pay 1 instead.", flavor: "Nobody older wanted the post.", rarity: "Rare", number: "014", copies: 2, balance: "Too strong beside two kilns." }, to: { keywords: ["Banked"] } },
    { type: "card", title: "Clean Boots", facts: { cost: "1", kind: "Event", rules: "Look at another player’s sand.", rarity: "Common", number: "031", copies: 4 } }, { type: "card", title: "The Sixth Kiln", facts: { cost: "5", kind: "Place", rules: "At dusk, light a lamp.", flavor: "It came late, but it came.", rarity: "Mythic", number: "002", copies: 1 } } ] },
  { piece: "The Long Shift", body: prose("Every episode is one night at one kiln. The fire never goes out on screen until the last season."), parts: [{ type: "season", title: "First winter", parts: [
    { type: "episode", title: "Dusk", summary: "A new warden and an old bell.", facts: { logline: "She has one night to learn what took Tamsin forty years." }, body: script("heading: INT. KILN HOUSE - NIGHT", "action: Heat you can see.", "character: TAMSIN", "dialogue: Don’t look at it. Listen to it.") }, { type: "episode", title: "Second bell", summary: "Somebody is buying the sand." }, { type: "episode", title: "Low water", summary: "The knock from under the floor." } ] }] },
  { piece: "Eleven Cold Bells", parts: [
    { type: "clue", title: "The misprinted timetable", summary: "One train that never existed.", facts: { spot: "Back page, bottom right", solution: "The missing minutes spell PEAT" }, to: { hidden_in: ["Marshlight Radio One"], unlocks: ["The number that rings"] } },
    { type: "clue", title: "A lamp in the window", summary: "It blinks.", facts: { spot: "Minute three", solution: "Eleven short, one long" }, to: { hidden_in: ["What the Heron Saw"], unlocks: ["The number that rings"] } },
    { type: "clue", title: "The number that rings", summary: "Dial it and wait for the breath.", facts: { solution: "Say the name of the sixth kiln" }, to: { unlocks: ["The letter"] } }, { type: "clue", title: "The letter", summary: "Addressed to the solver.", to: { reveal: ["Ilse let the fire go out"] } } ] },
  { piece: "Keeping a Fire", work: { cover: { subtitle: "What every warden should know", byline: "Set down by the wardens of Cinderwick" } } },
  { piece: "Underfoot", parts: [
    { type: "section", title: "Pillars", body: prose("Warmth is a resource. Sound is a map. Nobody is lost for long.") }, { type: "section", title: "Core loop", body: prose("Listen, step, listen again. Carry fire to the next kiln before the ice closes.") },
    { type: "mechanic", title: "Standing still", facts: { purpose: "Tells the player where the ice will open, if they stand still." } }, { type: "area", title: "The low marsh", facts: { goal: "Cross before dark" }, to: { place: ["Harrowmere"] } }, { type: "quest", title: "A coat full of ash", facts: { goal: "Bring the old fire to the new kiln", reward: "The long iron" }, to: { giver: ["Tamsin Orrel"], where: ["The low marsh"] } } ] },
  { piece: "Marsh Atlas", parts: [{ type: "web_page", title: "Front page", facts: { path: "/" }, body: prose("A map that thaws as you scroll."), parts: [{ type: "web_page", title: "The kilns", facts: { path: "/kilns" }, to: { shows: ["Cinderwick"] } }, { type: "web_page", title: "Letters", facts: { path: "/letters" } }] }] },
];
export const samplePieces: [title: string, medium: string, summary: string][] = [
  ["Wick and Weather", "Card game", "Keep your lamps lit and everyone else’s guessing."], ["The Long Shift", "TV show", "One kiln, one night an episode."], ["Eleven Cold Bells", "ARG", "A dead station starts taking calls."], ["Keeping a Fire", "Handbook", "The wardens’ own book."], ["Underfoot", "Video game", "Cross a marsh by ear."], ["Marsh Atlas", "Website", "The marsh, one page at a time."],
];

export async function insertSampleWork(tx: Tx, universeId: string, types: EntryType[], idOf: (title: string) => string) {
  const change = (piece: string, c: WorkChange) => changeWork(tx, universeId, c).then(() => piece), fieldsOf = (type: string, facts: Record<string, unknown>) => Object.fromEntries(Object.entries(facts).map(([key, v]) => { const f = types.find((t) => t.key === type)?.fields.find((x) => x.key === key); if (!f) throw new Error(`${type} has no ${key}`); return [f.id, v]; }));
  const named = new Map<string, string>(), find = (title: string) => named.get(title) ?? idOf(title);
  for (const w of work) {
    const pieceId = idOf(w.piece), entry = (await getEntry(tx, pieceId))!;
    if (w.work || w.facts || w.body) await saveEntry(tx, pieceId, entry.version, { ...(w.work ? { work: w.work } : {}), ...(w.facts ? { fields: fieldsOf("piece", w.facts) as Record<string, string | number> } : {}), ...(w.body ? { body: w.body } : {}) });
    const name = (list: Part[] = []) => { for (const p of list) { named.set(p.title, randomUUID()); name(p.parts); } }; name(w.parts);
    // Clues point ahead to one another, so everything is made first and linked after.
    const put = async (p: Part, parentId: string, index: number) => {
      const id = named.get(p.title)!; await change(w.piece, { op: "part.add", id, parentId, type: p.type, title: p.title, index, ...(p.body ? { body: p.body } : {}), fields: fieldsOf(p.type, p.facts ?? {}) as Record<string, string | number> });
      if (p.summary) await tx.update(entries).set({ summary: p.summary }).where(eq(entries.id, id));
      for (const [i, kid] of (p.parts ?? []).entries()) await put(kid, id, i);
    };
    for (const [i, p] of (w.parts ?? []).entries()) await put(p, pieceId, i);
    const join = async (list: Part[] = []): Promise<void> => { for (const p of list) { const id = named.get(p.title)!; let { version } = (await getEntry(tx, id))!; for (const [f, to] of Object.entries(fieldsOf(p.type, p.to ?? {}))) { const r = await setLinkField(tx, id, version, f, (to as string[]).map(find)); if (r.ok) version = r.version; } await join(p.parts); } };
    await join(w.parts);
  }
  const sheet = randomUUID(), ilse = idOf("Ilse Varnholt"), guide = (await getEntry(tx, idOf("How this world looks")))!, swatch = (name: string, hex: string) => ({ id: randomUUID(), name, hex });
  await change("", { op: "part.add", id: sheet, parentId: ilse, type: "reference_sheet", title: "Reference sheet", index: 0, fields: fieldsOf("reference_sheet", { features: "Burn scar across the left hand. Gray coat, too large.", prompt: "Watchful, tired, amused", avoid: "Armor, a crown" }) as Record<string, string> });
  await saveEntry(tx, sheet, (await getEntry(tx, sheet))!.version, { work: { palette: [swatch("Coat", "#4a5160"), swatch("Kiln light", "#d98a45")] } });
  await saveEntry(tx, guide.id, guide.version, { work: { palette: [swatch("Ice", "#9fb4c4"), swatch("Peat", "#2b2522"), swatch("Fire", "#e0913f")] } });
  const pick = (piece: string, slot: "chapter", target: string, note = "") => change(piece, { op: "pick.add", id: randomUUID(), sourceId: idOf(piece), targetId: idOf(target), slot, note });
  await pick("Keeping a Fire", "chapter", "The Kiln Wardens", "Who we are."); await pick("Keeping a Fire", "chapter", "Banking", "The first thing you’ll be taught."); await pick("Keeping a Fire", "chapter", "Fire remembers");
  await addBeat(tx, universeId, { sourceId: idOf("The bell under the ice"), pieceId: named.get("Under the floor")!, kind: "development", spot: "", note: "Closer than last time." });
  await addBeat(tx, universeId, { sourceId: idOf("Who sells the sand"), pieceId: named.get("Second bell")!, kind: "setup", spot: "", note: "A cart with no name on it." });
  const today = localDay(), scene = named.get("Counting the kilns")!;
  await tx.insert(writingDays).values([[1, 420], [2, 610], [4, 180], [5, 530], [6, 505], [9, 240], [12, 760], [13, 90]].map(([ago, words]) => ({ universeId, entryId: scene, day: addDays(today, -ago), words })));
}

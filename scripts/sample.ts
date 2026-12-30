import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Accent } from "@/components/ui/cx";
import type { Times } from "@/lib/calendar";
import type { BeatKind } from "@/lib/story";
import { entries } from "@/server/db/schema";
import { addCommission, addTask } from "@/server/world/production";
import { addBeat } from "@/server/world/stories";
import type { Database } from "@/server/db";
import { docOf, type Doc } from "@/lib/doc";
import { sampleById } from "@/lib/sample-world";
import type { Canon } from "@/lib/world";
import { addLink, createEntry, saveEntry, setLinkField, setTags } from "@/server/world/entries";
import type { Vec } from "@/lib/map";
import { changeMap, loadMap } from "@/server/world/map";
import type { Change } from "@/server/world/map-schemas";
import { insertSampleWork, samplePieces } from "./sample-work";
import { insertSampleWorlds } from "./sample-worlds";
import { addFlag } from "@/server/world/flags";
import { getCalendar, getRelations, getTypes, getUniverse, saveCalendar } from "@/server/world/universe";

/** Text is written with [[Page]] for links, "# " for headings, "> " for quotes and "- " for lists. */
type Page = { type: string; title: string; summary?: string; canon?: Canon; tags?: string[]; aliases?: string[]; facts?: Record<string, string | boolean>; to?: Record<string, string[]>; text?: string[]; /** [era, year] when it began and ended, and what changed */ from?: At; until?: At; changes?: [At, string][]; accent?: Accent };
type At = [era: string, year: number, part?: number];
const known = (id: string) => { const { title, summary, canon, tags } = sampleById(id); return { title, summary, canon, tags }; };

/** An invented world. None of it comes from the owner's. */
const pages: Page[] = [
  { type: "region", title: "The Cinder Reach", summary: "A thin arm of old stars where most of the light comes from things people made.", canon: "Canon" },
  { type: "system", title: "Tallow", summary: "One tired star and the nine bodies that still bother to circle it.", canon: "Canon", facts: { Star: "Orange dwarf" }, to: { Region: ["The Cinder Reach"] } },
  { type: "world", title: "Ostrava Deep", summary: "An ocean with a planet somewhere at the bottom of it.", canon: "Canon", tags: ["ocean"], facts: { Climate: "Storm belts, warm at the equator", "Day length": "31 hours", Population: "4 million, all afloat" }, to: { "Star system": ["Tallow"] },
    text: ["# Overview", "Nobody has seen the floor. The raft cities drift above it and trade in what the nets bring up. [[Harrowmere]] rises over the eastern storms every nine days, and the crews set their watches by it.", "# Economy", "Brine, wire and rumor. [[The Glaziers]] buy the first two."] },
  { type: "moon", ...known("harrowmere"), aliases: ["The Kiln Moon"], facts: { Climate: "Frozen marsh", "Day length": "9 days", Population: "210,000", Resources: "Peat, sand, glass" }, to: { Orbits: ["Ostrava Deep"], Rulers: ["The Glaziers"] },
    text: ["# Overview", "The ice on Harrowmere is never quiet. Peat burns under it all year, so the marsh creaks, settles and lets out steam where nobody expects it. Towns are built around a kiln because a kiln is the one fire you can see coming.", "The oldest of them is [[Cinderwick]], where [[Ilse Varnholt]] keeps the great kiln lit.", "# Places of note", "- [[Cinderwick]], the oldest kiln town", "- [[The Causeway]], open eleven weeks a year", "# Birds", "[[Ash Heron|The herons]] arrive with the first smoke.", "> A cold chimney is a grave with a door.", "# History", "It was settled for the sand. Everything else about the place was an accident, as told in [[The Winter the Kilns Went Out]]."] },
  { type: "station", title: "Cinderwick", summary: "A town of four thousand, wrapped around one fire.", canon: "Canon", facts: { Population: "4,000" }, to: { Location: ["Harrowmere"] }, text: ["Every street in Cinderwick runs downhill to the kiln, so that anything dropped finds its way there."] },
  { type: "path", title: "The Causeway", summary: "Forty miles of raised peat road between the kiln towns.", canon: "Draft", to: { Joins: ["Cinderwick", "Harrowmere"] } },
  { type: "character", from: ["The Kiln Years", 139], changes: [[["The Kiln Years", 158], "Becomes warden of Cinderwick"]], ...known("ilse"), aliases: ["The Young Warden"], facts: { Pronouns: "she/her", Occupation: "Kiln warden", Voice: "Short sentences. Answers the question before the one you asked.", Secret: "She let the fire go out on purpose." }, to: { Homeworld: ["Harrowmere"], "Species or people": ["Marshfolk"], "Member of": ["The Kiln Wardens"] },
    text: ["# Overview", "Ilse took the post at nineteen, when nobody older wanted it. She learned the work from [[Tamsin Orrel]] and disagrees with her about nearly all of it.", "# Arc", "In [[The Winter the Kilns Went Out]] she lets the great kiln die and has to say so."] },
  { type: "character", from: ["The Kiln Years", 95], title: "Tamsin Orrel", summary: "Retired warden, unretired opinions.", canon: "Canon", facts: { Occupation: "Kiln warden, retired" }, to: { Homeworld: ["Harrowmere"], "Species or people": ["Marshfolk"] } },
  { type: "character", title: "Corin Vale", summary: "Buys sand for the Glaziers and never says from whom.", canon: "Draft", to: { Homeworld: ["Ostrava Deep"], "Member of": ["The Glaziers"] } },
  { type: "species", title: "Marshfolk", summary: "People who read ice the way others read weather.", canon: "Canon", to: { Homeworlds: ["Harrowmere"] } },
  { type: "order", title: "The Kiln Wardens", summary: "One warden to a kiln, sworn to a fire rather than a town.", canon: "Canon", facts: { Training: "Seven winters", Tools: "Long iron, wet wool, a bell" } },
  { type: "faction", ...known("glaziers"), facts: { Goals: "Own the sand" }, to: { Leaders: ["Corin Vale"], "Based in": ["Cinderwick"] }, text: ["The Glaziers have never lit a fire. They lend sand to [[The Kiln Wardens]] at a rate that has not changed in sixty years, which is what makes everyone nervous."] },
  { type: "creature", ...known("heron"), facts: { Size: "Tall as a child", Sound: "A dry click" }, to: { Habitat: ["Harrowmere"] } },
  { type: "term", title: "Banking", summary: "Covering a fire so that it lasts the night.", canon: "Canon", tags: ["kiln-warden"], text: ["What [[The Kiln Wardens]] do at dusk. Also what [[The Glaziers]] do, with a different meaning."] },
  { type: "ability", title: "Ice-listening", summary: "Hearing where the ice will open before it does.", canon: "Draft", facts: {}, text: ["Common among [[Marshfolk]]. [[Tamsin Orrel]] says it is only patience."] },
  { type: "item", title: "Longlight Lamp", summary: "A glass lamp that holds one evening for about a year.", canon: "Draft", tags: ["glassmaking"], to: { "Made by": ["The Glaziers"] } },
  { type: "ship", title: "The Patient Margin", summary: "A sand hauler that has been late for forty years.", canon: "Draft", to: { "Home port": ["Cinderwick"], Owner: ["The Glaziers"] } },
  { type: "world", title: "Low Tannet", summary: "Farms under glass, and more sky than anyone asked for.", canon: "Canon", to: { "Star system": ["Tallow"] } },
  { type: "system", title: "Odd Lantern", summary: "Two stars that never quite agree on noon.", canon: "Canon", to: { Region: ["The Cinder Reach"] } },
  { type: "system", title: "Quill", summary: "A white star with nothing around it but a customs office.", canon: "Draft", to: { Region: ["The Cinder Reach"] } },
  { type: "path", title: "The Grit Road", summary: "The slow, safe way from Tallow to Quill.", canon: "Canon", to: { Joins: ["Tallow", "Odd Lantern", "Quill"] } },
  { type: "region", title: "The Woolgather", summary: "Nothing sent in there comes back as sound.", canon: "Draft" },
  { type: "journey", title: "The Margin runs late", summary: "One load of sand, eleven years overdue.", canon: "Draft", to: { "Who travels": ["The Patient Margin"] } },
  { type: "event", from: ["The Kiln Years", 160, 3], title: "The Eleven Cold Days", summary: "The great kiln goes out and nobody says why.", canon: "Canon", to: { Where: ["Cinderwick"] } },
  { type: "rule", title: "Fire remembers", summary: "A fire relit from its own ashes is the same fire.", canon: "Canon", facts: { Subject: "Kilns", Consequences: "Wardens keep ash in their coats." } },
  { type: "piece", ...known("winter"), from: ["The Kiln Years", 160, 3], facts: { Medium: "Short story", Stage: "Revising", "Release date": "2031-S4", Pitch: "Told by the town, one house at a time.", Logline: "A warden lets her town’s only fire go out, and has eleven days to explain." }, to: { Phase: ["First Sparks"], Settings: ["Harrowmere"], Cast: ["Ilse Varnholt", "Tamsin Orrel"] }, text: ["On the first day nobody noticed, because nobody looks at a thing that has always been there."] },
  { type: "brainstorm", title: "What if the sand is alive?", canon: "Brainstorm", text: ["It would explain why [[The Glaziers]] never let anyone weigh it twice."] },
  { type: "station", title: "Old Salt Road", summary: known("salt").summary, canon: "Retired" },
  { type: "era", title: "The Long Kindling", summary: "Before the first kiln, when fires were only ever found.", canon: "Canon", accent: "violet" },
  { type: "era", title: "The Kiln Years", summary: "Towns, bells and sand by the shipload.", canon: "Canon", accent: "ember" },
  { type: "era", title: "The Thaw", summary: "The marsh is opening, and nobody agrees whose fault it is.", canon: "Draft", accent: "pale" },
  { type: "event", title: "The first kiln is lit", summary: "Nobody wrote down who by.", canon: "Canon", from: ["The Kiln Years", 1], to: { Where: ["Cinderwick"] } },
  { type: "event", title: "The Sand Quarrel", summary: "Nine years of not quite a war.", canon: "Canon", from: ["The Kiln Years", 118], until: ["The Kiln Years", 127], to: { Where: ["Harrowmere"] }, text: ["[[The Glaziers]] called it a pricing dispute."] },
  { type: "event", title: "The Causeway sinks", summary: "Eleven miles of it, overnight.", canon: "Draft", from: ["The Thaw", 6], to: { Where: ["Harrowmere"] } },
  { type: "phase", title: "First Sparks", summary: "Small stories, to see what catches.", canon: "Canon", accent: "teal", facts: { Opens: "2031", Closes: "2032" } },
  { type: "phase", title: "The Great Kiln", summary: "The first long book, and everything that leans on it.", canon: "Draft", accent: "ember", facts: { Opens: "2033", Closes: "2035" } },
  { type: "phase", title: "Open Water", summary: "The marsh lets go.", canon: "Brainstorm", accent: "pale", facts: { Opens: "2036", Closes: "2037" } },
  { type: "series", title: "Kiln Songs", summary: "Records made in rooms with one fire in them.", canon: "Draft", facts: { "Title style": "Neon" } },
  { type: "series", title: "Marshlight Radio", summary: "A station with one listener, who writes back.", canon: "Draft", facts: { "Title style": "Broadcast" } },
  ...(([
    ["Peat", "Poem", "Released", "2031-02", "First Sparks", "", ["Tamsin Orrel"], ["The Kiln Years", 151], ""],
    ["Marshlight Radio One", "YouTube video", "Done", "2031-S2", "First Sparks", "Marshlight Radio", ["Corin Vale"], ["The Thaw", 2], ""],
    ["Nine Days Down", "Short story", "Revising", "2031-S3", "First Sparks", "", ["Ilse Varnholt"], ["The Thaw", 1], "Storybook"],
    ["Ember Room", "Score", "Drafting", "2032-S1", "First Sparks", "Kiln Songs", [], undefined, ""],
    ["What the Heron Saw", "Comic", "Drafting", "2032-S2", "First Sparks", "", ["Ilse Varnholt", "Tamsin Orrel"], ["The Kiln Years", 158], "Wide"],
    ["Marshlight Radio Two", "YouTube video", "Outline", "2032-S4", "First Sparks", "Marshlight Radio", ["Corin Vale"], ["The Thaw", 3], ""],
    ["The Warden of Cinderwick", "Novel", "Outline", "2033-10-07", "The Great Kiln", "", ["Ilse Varnholt", "Corin Vale", "Tamsin Orrel"], ["The Kiln Years", 160], "Engraved"],
    ["Bellwater", "Score", "Idea", "2033-10-09", "The Great Kiln", "Kiln Songs", [], undefined, ""],
    ["Sand Table", "Board game", "Idea", "2034-S2", "The Great Kiln", "", ["Corin Vale"], ["The Kiln Years", 118], "Wide"],
    ["The Quarrel at Low Marsh", "Novel", "Idea", "2035", "The Great Kiln", "", ["Tamsin Orrel"], ["The Kiln Years", 119], ""],
    ["Raft Season", "Film", "Idea", "2036-S3", "Open Water", "", ["Ilse Varnholt"], ["The Thaw", 8], "Engraved"],
    ["A Letter to the Tide", "Short story", "Idea", "", "", "", [], undefined, ""],
  ] as [string, string, string, string, string, string, string[], At | undefined, string][]).map(([title, medium, stage, release, phase, series, cast, from, look]): Page => ({
    type: "piece", title, canon: "Draft", from, facts: { Medium: medium, Stage: stage, ...(release ? { "Release date": release } : {}), ...(look ? { "Title style": look } : {}), ...(["The Warden of Cinderwick", "Raft Season"].includes(title) ? { Headliner: true } : {}) },
    to: { ...(phase ? { Phase: [phase] } : {}), ...(series ? { Series: [series] } : {}), ...(cast.length ? { Cast: cast } : {}), Settings: [title === "Raft Season" ? "Ostrava Deep" : "Harrowmere"] },
  }))),
  ...samplePieces.map(([title, medium, summary]): Page => ({ type: "piece", title, summary, canon: "Draft", facts: { Medium: medium, Stage: "Drafting" }, to: { Settings: ["Harrowmere"] } })),
  { type: "convergence", title: "Bell Week", summary: "The novel and the record land two days apart and finish each other’s sentences.", canon: "Draft", to: { Pieces: ["The Warden of Cinderwick", "Bellwater"] } },
  { type: "thread", title: "The bell under the ice", summary: "Something rings when the kiln burns low.", canon: "Draft" },
  { type: "thread", title: "Who sells the sand", summary: "Corin Vale’s supplier, never named.", canon: "Draft" },
  { type: "reveal", title: "Ilse let the fire go out", summary: "It was never an accident.", canon: "Canon" },
  { type: "reveal", title: "The sand is alive", summary: "It has been listening the whole time.", canon: "Brainstorm" },
  { type: "creator", title: "Juniper Vantz", summary: "Paints covers. Answers email on Tuesdays.", facts: { Role: "Illustrator" } },
  { type: "style_guide", title: "How this world looks", facts: { Mood: "Quiet, patient, a little cold", Lighting: "One warm source, everything else in dusk", "Prompt wording": "Painted, visible brushwork, muted colors", "What to avoid": "Lens flare, chrome, crowds" } },
  { type: "inbox", title: "A bell that only rings underwater", tags: ["ocean"], text: ["A bell that only rings underwater", "Maybe the raft cities use it to call the nets home?"] },
  { type: "inbox", title: "Someone who collects broken promises", text: ["Someone who collects broken promises"] },
];

export async function insertSampleWorld(db: Database) {
  const universeId = (await getUniverse(db)).id, types = await getTypes(db, universeId), relations = await getRelations(db, universeId);
  const typeOf = (key: string) => { const t = types.find((x) => x.key === key); if (!t) throw new Error(`No type called ${key}`); return t; };
  return db.transaction(async (tx) => {
    const made = new Map<string, { id: string; version: number }>();
    for (const p of pages) made.set(p.title, await createEntry(tx, { universeId, typeId: typeOf(p.type).id, title: p.title, summary: p.summary, aliases: p.aliases, canon: p.canon, useTemplate: false }));
    const idOf = (title: string) => { const m = made.get(title); if (!m) throw new Error(`No sample page called ${title}`); return m.id; };
    const inline = (text: string): Doc[] => text.split(/(\[\[.+?\]\])/).filter(Boolean).map((t) => { const m = /^\[\[(.+?)(?:\|(.+))?\]\]$/.exec(t); return m ? { type: "mention", attrs: { id: idOf(m[1]), title: m[1], label: m[2] ?? null } } : { type: "text", text: t }; });
    const p = (text: string): Doc => ({ type: "paragraph", content: inline(text) });
    const block = (line: string): Doc => line.startsWith("# ") ? { type: "heading", attrs: { level: 2 }, content: inline(line.slice(2)) } : line.startsWith("> ") ? { type: "blockquote", content: [p(line.slice(2))] } : line.startsWith("- ") ? { type: "bulletList", content: [{ type: "listItem", content: [p(line.slice(2))] }] } : p(line);
    for (const page of pages) {
      const type = typeOf(page.type), m = made.get(page.title)!, field = (label: string) => { const f = type.fields.find((x) => x.label === label); if (!f) throw new Error(`${type.name} has no fact called ${label}`); return f.id; };
      const blocks = (page.text ?? []).map(block).reduce<Doc[]>((all, b) => { const last = all.at(-1); if (b.type === "bulletList" && last?.type === "bulletList") last.content!.push(...b.content!); else all.push(b); return all; }, []);
      let version = m.version;
      const next = (r: Awaited<ReturnType<typeof saveEntry>>) => { if (!r.ok) throw new Error(`${page.title} changed while it was being made`); version = r.version; };
      if (blocks.length || page.facts) next(await saveEntry(tx, m.id, version, { ...(blocks.length ? { body: docOf(...blocks) } : {}), fields: Object.fromEntries(Object.entries(page.facts ?? {}).map(([k, v]) => [field(k), v])) }));
      for (const [label, titles] of Object.entries(page.to ?? {})) next(await setLinkField(tx, m.id, version, field(label), titles.map(idOf)));
      if (page.tags?.length) await setTags(tx, universeId, m.id, page.tags);
    }
    const era = (title: string) => idOf(title), date = ([e, year, part]: At) => ({ era: era(e), year, ...(part === undefined ? {} : { part }) });
    const calendar = await getCalendar(tx, universeId);
    await saveCalendar(tx, universeId, { ...calendar, eras: [{ id: era("The Long Kindling"), years: 60, countsDown: true }, { id: era("The Kiln Years"), years: 161 }, { id: era("The Thaw"), years: null }] });
    for (const page of pages) {
      const times: Times = { ...(page.from ? { from: date(page.from) } : {}), ...(page.until ? { to: date(page.until) } : {}), ...(page.changes ? { states: page.changes.map(([at, label]) => ({ id: randomUUID(), at: date(at), label })) } : {}) };
      if (!Object.keys(times).length && !page.accent) continue;
      const id = idOf(page.title), [{ version }] = await tx.select({ version: entries.version }).from(entries).where(eq(entries.id, id));
      await saveEntry(tx, id, version, { times, ...(page.accent ? { accent: page.accent } : {}) });
    }
    const beats: [string, BeatKind, string, string, string][] = [
      ["The bell under the ice", "setup", "Peat", "Last line", "Tamsin hears it and says nothing."], ["The bell under the ice", "development", "What the Heron Saw", "Page 14", "The heron looks down, not up."], ["The bell under the ice", "payoff", "The Warden of Cinderwick", "Chapter 30", ""],
      ["Who sells the sand", "setup", "Marshlight Radio One", "Minute 12", "A caller hangs up at the question."],
      ["Ilse let the fire go out", "hint", "Nine Days Down", "", "She is not surprised by the cold."], ["Ilse let the fire go out", "hint", "What the Heron Saw", "Page 20", ""], ["Ilse let the fire go out", "reveal", "The Warden of Cinderwick", "Chapter 22", ""],
      ["The sand is alive", "hint", "Sand Table", "Rulebook, back cover", ""],
    ];
    for (const [source, kind, piece, spot, note] of beats) await addBeat(tx, universeId, { sourceId: idOf(source), pieceId: idOf(piece), kind, spot, note });
    const warden = idOf("The Warden of Cinderwick"), painter = idOf("Juniper Vantz");
    await addTask(tx, universeId, warden, { title: "Outline the last third", dueOn: "2031-05-01", creatorId: null, status: "doing" });
    await addTask(tx, universeId, warden, { title: "Ask about foreign rights", dueOn: null, creatorId: null, status: "todo" });
    await addCommission(tx, universeId, warden, { ask: "Cover painting, front and spine", creatorId: painter, amount: 180000, currency: "USD", status: "In progress", dueOn: "2033-04-01", note: "Layered file, 600 dpi" });
    await addCommission(tx, universeId, idOf("What the Heron Saw"), { ask: "Three trial pages", creatorId: painter, amount: 45000, currency: "USD", status: "Paid", dueOn: null, note: "" });
    await addLink(tx, { universeId, sourceId: idOf("Tamsin Orrel"), targetId: idOf("Ilse Varnholt"), relationTypeId: relations.find((r) => r.key === "ally_of")!.id, note: "Taught her the work" });
    await addFlag(tx, { entryId: idOf("The Causeway"), kind: "question", note: "Who pays for the peat?", place: "entry" });

    const map = (c: Change) => changeMap(tx, universeId, c), put = async (title: string, o: Partial<Extract<Change, { op: "object.add" }>> = {}) => { const id = randomUUID(); await map({ op: "object.add", id, entryId: idOf(title), shape: "body", ...o }); return id; };
    const orbit = (radius: number, phase: number, speed: number, tilt = 8) => ({ at: [0, 0, 0] as Vec, orbit: { radius, tilt, speed, phase } });
    const tallow = await put("Tallow", { at: [0, 0, 0], look: { color: "ember", size: 2.4 } }), lantern = await put("Odd Lantern", { at: [16, 5, -9], look: { color: "brass" } }), quill = await put("Quill", { at: [30, -3, 6], look: { color: "pale", size: 1.4 } });
    const deep = await put("Ostrava Deep", { parentId: tallow, look: { color: "teal", rings: true }, ...orbit(6, 0.1, 0.6) }); await put("Low Tannet", { parentId: tallow, look: { color: "violet" }, ...orbit(9, 0.55, 0.35, -5) });
    const harrow = await put("Harrowmere", { parentId: deep, ...orbit(1.8, 0.3, 2, 20) }); await put("Cinderwick", { parentId: harrow, ...orbit(0.7, 0, 4) });
    await put("The Cinder Reach", { shape: "region", look: { color: "ember" }, region: { draw: "cloud", from: "members", reach: 8, blobs: [] } });
    await put("The Woolgather", { shape: "region", look: { color: "violet" }, region: { draw: "hull", from: "shape", reach: 5, blobs: [{ id: randomUUID(), at: [8, -10, 22], r: 6 }, { id: randomUUID(), at: [14, -8, 26], r: 5 }] } });
    const { styles } = await loadMap(tx, universeId), point = (on: string) => ({ id: randomUUID(), at: [0, 0, 0] as Vec, on });
    await put("The Grit Road", { shape: "path", styleId: styles[0]?.id ?? null, points: [point(tallow), point(lantern), point(quill)] });
    const stops: [string, number, number, string][] = [["Tallow", 150, 151, "Loads the sand."], ["Odd Lantern", 154, 156, "Waits for a part."], ["Quill", 161, 161, "Nobody is there to sign."]];
    for (const [position, [place, a, b, note]] of stops.entries()) await map({ op: "call.put", id: randomUUID(), journeyId: idOf("The Margin runs late"), placeId: idOf(place), arrives: date(["The Kiln Years", a]), leaves: date(["The Kiln Years", b]), note, position });
    await map({ op: "settings", guides: [{ id: randomUUID(), name: "Kilnward", kind: "direction", size: 30, at: [0, 0, 0], toward: [0, 1, 0], color: "pale" }, { id: randomUUID(), name: "The Level", kind: "band", size: 4, at: [14, 0, 4], toward: [50, 0, 0], color: "brass" }],
      stops: [{ id: randomUUID(), at: 60, name: "The first kiln", caption: "One fire on one moon, and everyone could see it." }, { id: randomUUID(), at: 177, name: "The Sand Quarrel", caption: "Nobody would call it a war." }, { id: randomUUID(), at: 220, name: "The Eleven Cold Days", caption: "The Causeway towns go dark together." }] });
    await insertSampleWork(tx, universeId, types, idOf);
    await insertSampleWorlds(tx, universeId, types, relations, idOf, (n) => date(["The Kiln Years", n]));
    return made.size;
  });
}

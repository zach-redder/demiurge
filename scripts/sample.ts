import type { Database } from "@/server/db";
import { docOf, type Doc } from "@/lib/doc";
import { sampleById } from "@/lib/sample-world";
import type { Canon } from "@/lib/world";
import { addLink, createEntry, saveEntry, setLinkField, setTags } from "@/server/world/entries";
import { addFlag } from "@/server/world/flags";
import { getRelations, getTypes, getUniverse } from "@/server/world/universe";

/** Text is written with [[Page]] for links, "# " for headings, "> " for quotes and "- " for lists. */
type Page = { type: string; title: string; summary?: string; canon?: Canon; tags?: string[]; aliases?: string[]; facts?: Record<string, string>; to?: Record<string, string[]>; text?: string[] };
const known = (id: string) => { const { title, summary, canon, tags } = sampleById(id); return { title, summary, canon, tags }; };

/** An invented world. None of it comes from the owner's. */
const pages: Page[] = [
  { type: "region", title: "The Cinder Reach", summary: "A thin arm of old stars where most of the light comes from things people made.", canon: "Canon" },
  { type: "system", title: "Pell", summary: "One tired star and the nine bodies that still bother to circle it.", canon: "Canon", facts: { Star: "Orange dwarf" }, to: { Region: ["The Cinder Reach"] } },
  { type: "world", title: "Ostrava Deep", summary: "An ocean with a planet somewhere at the bottom of it.", canon: "Canon", tags: ["ocean"], facts: { Climate: "Storm belts, warm at the equator", "Day length": "31 hours", Population: "4 million, all afloat" }, to: { "Star system": ["Pell"] },
    text: ["# Overview", "Nobody has seen the floor. The raft cities drift above it and trade in what the nets bring up. [[Harrowmere]] rises over the eastern storms every nine days, and the crews set their watches by it.", "# Economy", "Brine, wire and rumor. [[The Glaziers]] buy the first two."] },
  { type: "moon", ...known("harrowmere"), aliases: ["The Kiln Moon"], facts: { Climate: "Frozen marsh", "Day length": "9 days", Population: "210,000", Resources: "Peat, sand, glass" }, to: { Orbits: ["Ostrava Deep"], Rulers: ["The Glaziers"] },
    text: ["# Overview", "The ice on Harrowmere is never quiet. Peat burns under it all year, so the marsh creaks, settles and lets out steam where nobody expects it. Towns are built around a kiln because a kiln is the one fire you can see coming.", "The oldest of them is [[Cinderwick]], where [[Ilse Varnholt]] keeps the great kiln lit.", "# Places of note", "- [[Cinderwick]], the oldest kiln town", "- [[The Causeway]], open eleven weeks a year", "# Birds", "[[Ash Heron|The herons]] arrive with the first smoke.", "> A cold chimney is a grave with a door.", "# History", "It was settled for the sand. Everything else about the place was an accident, as told in [[The Winter the Kilns Went Out]]."] },
  { type: "station", title: "Cinderwick", summary: "A town of four thousand, wrapped around one fire.", canon: "Canon", facts: { Population: "4,000" }, to: { Location: ["Harrowmere"] }, text: ["Every street in Cinderwick runs downhill to the kiln, so that anything dropped finds its way there."] },
  { type: "path", title: "The Causeway", summary: "Forty miles of raised peat road between the kiln towns.", canon: "Draft", to: { Joins: ["Cinderwick", "Harrowmere"] } },
  { type: "character", ...known("ilse"), aliases: ["The Young Warden"], facts: { Pronouns: "she/her", Occupation: "Kiln warden", Voice: "Short sentences. Answers the question before the one you asked.", Secret: "She let the fire go out on purpose." }, to: { Homeworld: ["Harrowmere"], "Species or people": ["Marshfolk"], "Member of": ["The Kiln Wardens"] },
    text: ["# Overview", "Ilse took the post at nineteen, when nobody older wanted it. She learned the work from [[Tamsin Orrel]] and disagrees with her about nearly all of it.", "# Arc", "In [[The Winter the Kilns Went Out]] she lets the great kiln die and has to say so."] },
  { type: "character", title: "Tamsin Orrel", summary: "Retired warden, unretired opinions.", canon: "Canon", facts: { Occupation: "Kiln warden, retired" }, to: { Homeworld: ["Harrowmere"], "Species or people": ["Marshfolk"] } },
  { type: "character", title: "Corin Vale", summary: "Buys sand for the Glaziers and never says from whom.", canon: "Draft", to: { Homeworld: ["Ostrava Deep"], "Member of": ["The Glaziers"] } },
  { type: "species", title: "Marshfolk", summary: "People who read ice the way others read weather.", canon: "Canon", to: { Homeworlds: ["Harrowmere"] } },
  { type: "order", title: "The Kiln Wardens", summary: "One warden to a kiln, sworn to a fire rather than a town.", canon: "Canon", facts: { Training: "Seven winters", Tools: "Long iron, wet wool, a bell" } },
  { type: "faction", ...known("glaziers"), facts: { Goals: "Own the sand" }, to: { Leaders: ["Corin Vale"], "Based in": ["Cinderwick"] }, text: ["The Glaziers have never lit a fire. They lend sand to [[The Kiln Wardens]] at a rate that has not changed in sixty years, which is what makes everyone nervous."] },
  { type: "creature", ...known("heron"), facts: { Size: "Tall as a child", Sound: "A dry click" }, to: { Habitat: ["Harrowmere"] } },
  { type: "term", title: "Banking", summary: "Covering a fire so that it lasts the night.", canon: "Canon", tags: ["kiln-warden"], text: ["What [[The Kiln Wardens]] do at dusk. Also what [[The Glaziers]] do, with a different meaning."] },
  { type: "ability", title: "Ice-listening", summary: "Hearing where the ice will open before it does.", canon: "Draft", facts: {}, text: ["Common among [[Marshfolk]]. [[Tamsin Orrel]] says it is only patience."] },
  { type: "item", title: "Longlight Lamp", summary: "A glass lamp that holds one evening for about a year.", canon: "Draft", tags: ["glassmaking"], to: { "Made by": ["The Glaziers"] } },
  { type: "ship", title: "The Patient Margin", summary: "A sand hauler that has been late for forty years.", canon: "Draft", to: { "Home port": ["Cinderwick"], Owner: ["The Glaziers"] } },
  { type: "event", title: "The Eleven Cold Days", summary: "The great kiln goes out and nobody says why.", canon: "Canon", to: { Where: ["Cinderwick"] } },
  { type: "rule", title: "Fire remembers", summary: "A fire relit from its own ashes is the same fire.", canon: "Canon", facts: { Subject: "Kilns", Consequences: "Wardens keep ash in their coats." } },
  { type: "piece", ...known("winter"), facts: { Medium: "Short story", Logline: "A warden lets her town’s only fire go out, and has eleven days to explain." }, to: { Settings: ["Harrowmere"], Cast: ["Ilse Varnholt", "Tamsin Orrel"] }, text: ["On the first day nobody noticed, because nobody looks at a thing that has always been there."] },
  { type: "brainstorm", title: "What if the sand is alive?", canon: "Brainstorm", text: ["It would explain why [[The Glaziers]] never let anyone weigh it twice."] },
  { type: "station", title: "Old Salt Road", summary: known("salt").summary, canon: "Retired" },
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
    await addLink(tx, { universeId, sourceId: idOf("Tamsin Orrel"), targetId: idOf("Ilse Varnholt"), relationTypeId: relations.find((r) => r.key === "ally_of")!.id, note: "Taught her the work" });
    await addFlag(tx, { entryId: idOf("The Causeway"), kind: "question", note: "Who pays for the peat?", place: "entry" });
    return made.size;
  });
}

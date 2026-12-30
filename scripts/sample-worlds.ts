import { randomUUID } from "node:crypto";
import type { Ink, Item, Drawing, Point } from "@/lib/chart";
import { newDrawing } from "@/lib/chart";
import type { WorldDate } from "@/lib/calendar";
import { addLink, createEntry, describeLink, getEntry, linksOf, saveEntry, setLinkField } from "@/server/world/entries";
import type { EntryType, RelationType, Tx } from "@/server/world/universe";
import { changeWork } from "@/server/world/work";

/** The people of one made-up family: name, summary, born, died. Years of the second sample era. */
const people: [title: string, summary: string, born: number, died?: number][] = [
  ["Bertil Orrel", "Lit the great kiln twice and took credit for a third.", 40, 104], ["Sunniva Haske", "Kept the accounts, and therefore the town.", 43, 118],
  ["Wendeth Orrel", "Warden for twenty-seven winters without a day off.", 64, 131], ["Josse Orrel", "Went for sand and came back with opinions.", 68, 97], ["Edric Pallow", "Made bells. Married one of his customers.", 60, 129],
  ["Rurik Orrel", "Could mend anything except a quarrel.", 98, 150], ["Liv Varnholt", "Reads weather off the backs of herons.", 101], ["Aske Varnholt", "Younger brother, louder boots.", 142],
];
const born: [parent: string, ...children: string[]][] = [["Bertil Orrel", "Wendeth Orrel", "Josse Orrel"], ["Sunniva Haske", "Wendeth Orrel", "Josse Orrel"], ["Wendeth Orrel", "Tamsin Orrel", "Rurik Orrel"], ["Edric Pallow", "Tamsin Orrel", "Rurik Orrel"], ["Rurik Orrel", "Ilse Varnholt", "Aske Varnholt"], ["Liv Varnholt", "Ilse Varnholt", "Aske Varnholt"]];
const wed: [string, string, number, number?][] = [["Bertil Orrel", "Sunniva Haske", 62, 104], ["Wendeth Orrel", "Edric Pallow", 90, 129], ["Rurik Orrel", "Liv Varnholt", 125, 150]];

const words: [word: string, sound: string, speech: string, meaning: string, root?: string, notes?: string][] = [
  ["skell", "SKEL", "Noun", "ice that is safe to walk on"], ["skellin", "SKEL-in", "Verb", "to test the ice with a foot before trusting it", "skell"], ["unskell", "un-SKEL", "Adjective", "unsafe; also said of promises", "skell", "Rude if said about a person who is present."],
  ["vash", "VAHSH", "Noun", "ash kept for relighting a fire"], ["vashna", "VAHSH-na", "Noun", "warden; one who carries ash", "vash"], ["tunnock", "TUN-ock", "Noun", "a kiln, or the town around it"], ["orrin", "OR-in", "Adjective", "quiet in the way that means something is coming"],
  ["hesk", "HESK", "Verb", "to bank a fire for the night"], ["lum", "LUM", "Number", "one; also the only kiln in sight"],
];
const phrases: [phrase: string, meaning: string, literal: string, used: string][] = [
  ["Vash na tunnock", "Good night", "ash to the kiln", "Said by whoever leaves the room last."], ["Skell under you", "Safe travels", "good ice under you", "Said at a door, never on the ice itself."], ["Orrin, orrin", "Hush, listen", "quiet, quiet", "To children, and to visitors."],
];

const area = (points: Point[], ink: Ink, more: Partial<Extract<Item, { t: "area" }>> = {}): Item => ({ id: randomUUID(), t: "area", points, ink, texture: "none", smooth: true, rough: 0.3, soft: 0, opacity: 1, edge: null, width: 3, shore: false, ...more });
const line = (points: Point[], ink: Ink, style: Extract<Item, { t: "line" }>["style"], width: number): Item => ({ id: randomUUID(), t: "line", points, ink, style, smooth: true, rough: 0.15, width, opacity: 1 });
const symbol = (at: Point, name: string, size = 60): Item => ({ id: randomUUID(), t: "symbol", at, symbol: name, file: null, size, turn: 0, ink: "chalk" });
const label = (at: Point, text: string, size: number, more: Partial<Extract<Item, { t: "label" }>> = {}): Item => ({ id: randomUUID(), t: "label", at, text, font: "display", italic: false, size, spacing: 2, turn: 0, ink: "chalk", curve: null, ...more });
const pin = (at: Point, entryId: string): Item => ({ id: randomUUID(), t: "pin", at, entryId, named: true, size: 48 });
const fill = (d: Drawing, on: Record<string, Item[]>): Drawing => ({ ...d, layers: d.layers.map((l) => ({ ...l, items: on[l.name] ?? [] })) });

/** Maps, a family and a language for the sample world. All of it invented for this file. */
export async function insertSampleWorlds(tx: Tx, universeId: string, types: EntryType[], relations: RelationType[], idOf: (title: string) => string, year: (n: number) => WorldDate) {
  const typeOf = (key: string) => types.find((t) => t.key === key)!, field = (type: string, key: string) => typeOf(type).fields.find((f) => f.key === key)!.id, relation = (key: string) => relations.find((r) => r.key === key)!.id;
  const made = new Map<string, string>(), at = (title: string) => made.get(title) ?? idOf(title);
  const page = async (key: string, title: string, summary: string, patch: Parameters<typeof saveEntry>[3] = {}) => { const e = await createEntry(tx, { universeId, typeId: typeOf(key).id, title, summary, canon: "Canon", useTemplate: false }); made.set(title, e.id); if (Object.keys(patch).length) await saveEntry(tx, e.id, e.version, patch); return e.id; };
  const tie = async (a: string, key: string, b: string, note = "", from?: number, to?: number) => {
    await addLink(tx, { universeId, sourceId: at(a), targetId: at(b), relationTypeId: relation(key), note });
    if (from === undefined && to === undefined) return;
    const l = (await linksOf(tx, at(a))).find((x) => x.outgoing && x.relationId === relation(key) && x.entry.id === at(b)); if (l) await describeLink(tx, l.id, { note, starts: from === undefined ? null : year(from), ends: to === undefined ? null : year(to) });
  };

  for (const [title, summary, from, to] of people) await page("character", title, summary, { times: { from: year(from), ...(to ? { to: year(to) } : {}) } });
  await page("house", "The Orrels", "Five generations of people who will not leave a fire alone.", { times: { from: year(40) } });
  for (const [parent, ...children] of born) for (const c of children) await tie(parent, "parent_of", c);
  for (const [a, b, from, to] of wed) await tie(a, "married_to", b, "", from, to);
  for (const [name, from, to] of [["Bertil Orrel", 62, 104], ["Wendeth Orrel", 104, 131], ["Tamsin Orrel", 131, undefined]] as const) await tie(name, "leads", "The Orrels", "", from, to);
  for (const name of ["Bertil Orrel", "Wendeth Orrel", "Josse Orrel", "Tamsin Orrel", "Rurik Orrel"]) await tie(name, "member_of", "The Orrels");
  await tie("Ilse Varnholt", "heir_to", "The Orrels", "If she wants it"); await tie("Ilse Varnholt", "enemy_of", "Corin Vale", "Since the clean boots");

  const country = await page("chart", "Kiln Country", "The marsh from the Causeway to the salt line.", { drawing: fill(newDrawing("world"), {
    Land: [area([[320, 380], [700, 220], [1180, 260], [1560, 440], [1600, 820], [1240, 1120], [760, 1160], [380, 900]], "land", { shore: true, edge: "night", width: 4 })],
    Terrain: [area([[620, 420], [980, 380], [1080, 620], [820, 740], [600, 640]], "marsh", { texture: "reeds", soft: 10 }), area([[1160, 700], [1420, 660], [1440, 860], [1220, 960]], "forest", { texture: "trees", soft: 8 })],
    Water: [line([[1000, 300], [960, 520], [1060, 760], [980, 960], [1010, 1130]], "shallow", "river", 14)],
    Routes: [line([[560, 820], [820, 800], [1120, 560], [1340, 520]], "sand", "road", 7)],
    Places: [symbol([1300, 420], "mountain", 80), symbol([1390, 480], "mountain", 64), pin([560, 820], idOf("Cinderwick")), pin([1120, 560], idOf("The Causeway"))],
    Labels: [label([840, 590], "The Creaking Marsh", 40, { italic: true, font: "reading" }), label([1500, 1160], "The Salt Line", 46, { curve: [[1280, 1200], [1500, 1130], [1720, 1000]] })],
  }) });
  const streets = await page("chart", "Cinderwick, street by street", "Every street ends at the great kiln, sooner or later.", { drawing: fill(newDrawing("city"), {
    Water: [area([[0, 1080], [700, 1020], [1400, 1090], [2000, 1010], [2000, 1400], [0, 1400]], "shallow", { texture: "waves" })],
    Buildings: ([[420, 360], [720, 300], [1240, 320], [1480, 480], [420, 640], [1300, 760]] as Point[]).map(([x, y]) => area([[x, y], [x + 200, y], [x + 200, y + 140], [x, y + 140]], "rock", { smooth: false, rough: 0, edge: "chalk", width: 4 })),
    Roads: [line([[200, 560], [980, 560], [1800, 640]], "sand", "road", 16), line([[980, 200], [980, 1000]], "sand", "road", 12)], Places: [symbol([980, 560], "tower", 120)], Labels: [label([980, 700], "The Great Kiln", 48)],
  }) });
  for (const [chart, of] of [[country, "Harrowmere"], [streets, "Cinderwick"]] as const) { const saved = await setLinkField(tx, chart, (await getEntry(tx, chart))!.version, field("chart", "shows"), [idOf(of)]); if (!saved.ok) throw new Error("A sample map changed while it was being made"); }

  const cant = await page("language", "Marsh Cant", "A working language: eleven words for ice and none for sorry.");
  await page("culture", "Kiln towns", "People who set their clocks by one fire."); await tie("Kiln towns", "speaks", "Marsh Cant"); await tie("Kiln towns", "located_in", "Harrowmere"); await tie("Ilse Varnholt", "speaks", "Marsh Cant");
  const part = async (type: string, title: string, meaning: string, facts: Record<string, string | undefined>) => {
    const id = randomUUID(); made.set(title, id);
    await changeWork(tx, universeId, { op: "part.add", id, parentId: cant, type, title, fields: Object.fromEntries(Object.entries(facts).flatMap(([k, v]) => (v ? [[field(type, k), v]] : []))) });
    await saveEntry(tx, id, (await getEntry(tx, id))!.version, { summary: meaning });
  };
  for (const [title, sound, speech, meaning, , notes] of words) await part("word", title, meaning, { sound, speech, notes });
  for (const [title, , , , root] of words) if (root) await setLinkField(tx, at(title), (await getEntry(tx, at(title)))!.version, field("word", "root"), [at(root)]);
  for (const [title, meaning, literal, used] of phrases) await part("phrase", title, meaning, { literal, used });
}

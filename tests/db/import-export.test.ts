import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, getTableName, isNull, sql } from "drizzle-orm";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assetsIn, docOf, paragraph, walk } from "@/lib/doc";
import { assets, entries, importBatches } from "@/server/db/schema";
import { createAsset } from "@/server/world/assets";
import { addLink, createEntry, getEntry, linksOf, saveEntry, setLinkField, setTags, tagsOf } from "@/server/world/entries";
import { exportedTables, exportFiles, privateTables, zipStream } from "@/server/world/export";
import { commitImport, listImports, previewImport, undoImport } from "@/server/world/import";
import { readSources, splitSections } from "@/server/world/import-read";
import { getRelations, getTypes, getUniverse, type EntryType } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";
import { png } from "../helpers/png";

type T = Awaited<ReturnType<typeof freshDatabase>>;
let t: T, universeId: string, types: EntryType[], folder: string;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "demiurge-files-"));
  process.env.FILES_DIR = folder;
  t = await freshDatabase();
  universeId = (await getUniverse(t.db)).id;
  types = await getTypes(t.db, universeId);
});
afterAll(async () => { await t.pool.end(); await rm(folder, { recursive: true, force: true }); });
const type = (key: string) => types.find((x) => x.key === key)!;
const md = (path: string, text: string) => ({ path, data: strToU8(text) });
const everything = (read: Awaited<ReturnType<typeof readSources>>, more = {}) => ({ source: "test", typeId: type("term").id, include: Object.fromEntries(read.drafts.map((d) => [d.key, null as string | null])), files: read.files.map((f) => f.path), stubs: true, ...more });
const byTitle = async (title: string, db: T["db"] = t.db) => (await db.select().from(entries).where(sql`${eq(entries.title, title)} and ${isNull(entries.deletedAt)}`))[0];

const vault = () => [{ path: "vault.zip", data: zipSync({
  "vault/Characters/Odo Brine.md": strToU8("---\naliases: [The Pilot]\ntags: [crew, salt]\npronouns: he/him\nfavorite food: eels\n---\n# Odo Brine\n\nHe flies the [[Merrow]] out of [[Nine Lamps|the harbor]].\n\n![[merrow.png]]\n\nHe distrusts [[Nobody Yet]]."),
  "vault/Ships/Merrow.md": strToU8("Piloted by [[the pilot]].\n\nhttps://youtu.be/abcdefghijk"),
  "vault/Nine Lamps.md": strToU8("A harbor.\n\n![[Merrow]]"),
  "vault/pics/merrow.png": png(),
  "vault/.obsidian/app.json": strToU8("{}"),
  "vault/notes.pdf": strToU8("%PDF-1.4"),
}) }];

describe("importing a folder", () => {
  it("previews without changing anything", async () => {
    const before = await t.db.select().from(entries);
    const p = await previewImport(t.db, universeId, await readSources(vault()));
    expect(p.items.map((i) => [i.title, i.typeId])).toEqual([["Odo Brine", type("character").id], ["Nine Lamps", null], ["Merrow", type("ship").id]]);
    expect(p.files).toEqual([{ path: "vault/pics/merrow.png", name: "merrow.png", duplicate: false }]);
    expect(p.missing).toEqual(["Nobody Yet"]);
    expect(p.problems.map((x) => x.path)).toEqual(["vault/notes.pdf"]);
    expect(await t.db.select().from(entries)).toHaveLength(before.length);
  });

  it("turns names into real links, then undoes it all at once", async () => {
    const read = await readSources(vault()), result = await commitImport(t.db, universeId, read, everything(read));
    expect(result.count).toBe(5); // Three pages, a picture and a stub
    const odo = await byTitle("Odo Brine"), ship = await byTitle("Merrow"), port = await byTitle("Nine Lamps");
    expect(odo).toMatchObject({ aliases: ["The Pilot"], typeId: type("character").id, authorNotes: "favorite food: eels" });
    expect(Object.values(odo.fields)).toEqual(["he/him"]);
    expect((await tagsOf(t.db, [odo.id])).map((x) => x.name)).toEqual(["crew", "salt"]);
    expect((await linksOf(t.db, odo.id)).filter((l) => l.outgoing).map((l) => l.entry.title)).toEqual(["Merrow", "Nine Lamps", "Nobody Yet"]);
    expect((await linksOf(t.db, ship.id)).filter((l) => !l.outgoing).map((l) => l.entry.title).sort()).toEqual(["Nine Lamps", "Odo Brine"]);
    expect([...walk(port.body)].some((n) => n.type === "entryCard" && n.attrs?.id === ship.id)).toBe(true);
    expect(assetsIn(odo.body).size).toBe(1);
    expect([...walk(ship.body)].find((n) => n.type === "video")?.attrs?.url).toBe("https://youtu.be/abcdefghijk");

    // A second look now calls them duplicates
    const again = await previewImport(t.db, universeId, read);
    expect(again.items.every((i) => i.duplicate?.id)).toBe(true);
    expect(again.files[0].duplicate).toBe(true);
    expect(again.missing).toEqual([]);

    const mine = await createEntry(t.db, { universeId, typeId: type("term").id, title: "Written by hand" });
    expect(await undoImport(t.db, universeId, result.batchId)).toBeGreaterThanOrEqual(5);
    expect(await byTitle("Odo Brine")).toBeUndefined();
    expect(await getEntry(t.db, mine.id)).not.toBeNull();
    expect(await listImports(t.db, universeId)).toEqual([]);
    expect(await undoImport(t.db, universeId, result.batchId)).toBe(0);
  });

  it("brings in only what was ticked, and points to pages that already exist", async () => {
    const known = await createEntry(t.db, { universeId, typeId: type("ship").id, title: "Merrow", useTemplate: false });
    const read = await readSources(vault()), odo = read.drafts.find((d) => d.title === "Odo Brine")!;
    const { batchId, count } = await commitImport(t.db, universeId, read, everything(read, { include: { [odo.key]: null }, files: [], stubs: false }));
    expect(count).toBe(1);
    const entry = await byTitle("Odo Brine");
    expect((await linksOf(t.db, entry.id)).map((l) => l.entry.id)).toEqual([known.id]);
    expect(entry.bodyText).toContain("Nobody Yet"); // Left as plain words
    expect(entry.bodyText).toContain("the harbor");
    await undoImport(t.db, universeId, batchId);
  });

  it("leaves nothing behind when it fails partway", async () => {
    const count = async () => [(await t.db.select().from(entries)).length, (await t.db.select().from(assets)).length, (await t.db.select().from(importBatches)).length, existsSync(join(folder, "assets")) ? (await readdir(join(folder, "assets"))).length : 0];
    const before = await count(), read = await readSources([...vault(), { path: "zz-broken.png", data: png().slice(0, 12) }]);
    await expect(commitImport(t.db, universeId, read, everything(read))).rejects.toThrow(/damaged/);
    expect(await count()).toEqual(before);
  });
});

describe("importing documents", () => {
  const docx = () => {
    const p = (text: string, style = "") => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
    const cell = (s: string) => `<w:tc>${p(s)}</w:tc>`;
    return { path: "Field guide.docx", data: zipSync({
      "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
      "_rels/.rels": strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
      "word/styles.xml": strToU8('<?xml version="1.0"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>'),
      "word/document.xml": strToU8(`<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${p("An opening note &amp; more.")}${p("Lamp eels", "Heading1")}${p("They glow.")}<w:tbl><w:tr>${cell("Length")}${cell("2 m")}</w:tr></w:tbl>${p("Salt moths", "Heading1")}${p("They don’t.")}</w:body></w:document>`),
    }) };
  };
  it("cuts a Word file into one page per section", async () => {
    const read = await readSources([docx()]);
    expect(read.problems).toEqual([]);
    expect(read.drafts.map((d) => d.title)).toEqual(["Field guide", "Lamp eels", "Salt moths"]);
    expect(read.drafts[0].body).toEqual(docOf(paragraph("An opening note & more.")));
    expect(read.drafts[1].body.content!.map((n) => n.type)).toEqual(["paragraph", "table"]);
    expect((await readSources([docx()], "files")).drafts).toHaveLength(1);
  });
  it("cuts at the main headings and keeps every word", () => {
    const h = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
    const parts = splitSections(docOf(h(1, "Guide"), paragraph("Intro"), h(2, "A"), h(3, "Detail"), paragraph("a"), h(2, "B"), paragraph("b")), "file");
    expect(parts.map((p) => [p.title, p.body.content!.length])).toEqual([["Guide", 1], ["A", 2], ["B", 1]]);
    expect(splitSections(docOf(paragraph("only text")), "file")).toEqual([{ title: "file", body: docOf(paragraph("only text")) }]);
  });
  it("refuses archives that lie about their size", async () => {
    const honest = zipSync({ "word/document.xml": new Uint8Array(200_000), "a.md": strToU8("x") }), forged = Buffer.from(honest);
    // Rewrite the declared size in the central directory
    const at = forged.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    forged.writeUInt32LE(10, at + 24);
    for (const path of ["bomb.docx", "bomb.zip"]) {
      const read = await readSources([{ path, data: new Uint8Array(forged) }]);
      expect(read.drafts.reduce((n, d) => n + d.words, 0)).toBeLessThan(5);
      expect(read.problems.length).toBeGreaterThan(0);
    }
  });
  it("reports damaged files instead of failing", async () => {
    const read = await readSources([{ path: "bad.docx", data: strToU8("nope") }, { path: "bad.zip", data: strToU8("nope") }, md("ok.md", "Fine")]);
    expect(read.problems.map((p) => p.path).sort()).toEqual(["bad.docx", "bad.zip"]);
    expect(read.drafts).toHaveLength(1);
  });
});

describe("full export", () => {
  const unzip = async (stream: ReadableStream<Uint8Array>) => unzipSync(new Uint8Array(await new Response(stream).arrayBuffer()));

  it("covers every table except the sign-in ones", async () => {
    const { rows } = await t.pool.query("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'");
    expect([...Object.values(exportedTables).map((x) => getTableName(x)), ...privateTables].sort()).toEqual(rows.map((r) => r.table_name).sort());
  });

  it("comes back whole in an empty universe", async () => {
    const other = await freshDatabase("copy");
    try {
      const home = (await getUniverse(other.db)).id, theirs = await getTypes(other.db, home), f = (key: string, label: string) => type(key).fields.find((x) => x.label === label)!.id;
      const moon = await createEntry(t.db, { universeId, typeId: type("moon").id, title: "Thresh: the 2nd?", useTemplate: false });
      const twin = await createEntry(t.db, { universeId, typeId: type("term").id, title: "thresh  the 2nd", useTemplate: false }); // The same file name once cleaned
      const image = await createAsset(t.db, universeId, { name: "gate map.png", data: png(5, 5) });
      const ava = await createEntry(t.db, { universeId, typeId: type("character").id, title: "Ava Reed", aliases: ["Reed, Ava"], summary: 'Says "no"', useTemplate: false });
      const body = docOf(
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Early life" }] },
        { type: "paragraph", content: [{ type: "text", text: "Left " }, { type: "mention", attrs: { id: moon.id, title: "stale name" } }, { type: "text", text: " for " }, { type: "mention", attrs: { id: twin.id, title: "x", label: "a word" } }, { type: "text", text: "." }] },
        { type: "image", attrs: { assetId: image.id, caption: "The gate" } },
      );
      await saveEntry(t.db, ava.id, 1, { body, imageId: image.id, authorNotes: "line one\nline two", fields: { [f("character", "Occupation")]: "Bell: tuner" } });
      await setLinkField(t.db, ava.id, 2, f("character", "Homeworld"), [moon.id]);
      await addLink(t.db, { universeId, sourceId: ava.id, targetId: twin.id, relationTypeId: (await getRelations(t.db, universeId)).find((r) => r.key === "causes")!.id, note: "by accident" });
      await setTags(t.db, universeId, ava.id, ["bells, broken", "crew"]);

      const files = await unzip(zipStream(await exportFiles(t.db)));
      const names = Object.keys(files);
      expect(names).toEqual(expect.arrayContaining(["README.txt", "data/entries.json", "markdown/Characters/Ava Reed.md", "markdown/Moons/Thresh the 2nd.md", "markdown/Terms/thresh the 2nd (2).md", "files/gate map.png"]));
      expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
      expect(Buffer.from(files["files/gate map.png"]).equals(Buffer.from(png(5, 5)))).toBe(true);
      expect(JSON.parse(strFromU8(files["data/entries.json"]))).toHaveLength((await t.db.select().from(entries)).length); // The trash too
      expect(strFromU8(files["markdown/Characters/Ava Reed.md"])).toContain("Left [[Thresh the 2nd]] for [[thresh the 2nd (2)|a word]].");

      const read = await readSources([{ path: "export.zip", data: zipSync(files) }]);
      expect(read.problems).toEqual([]);
      await commitImport(other.db, home, read, { source: "export.zip", typeId: theirs.find((x) => x.key === "term")!.id, include: Object.fromEntries(read.drafts.map((d) => [d.key, null])), files: read.files.map((x) => x.path), stubs: false });
      const back = await byTitle("Ava Reed", other.db), character = theirs.find((x) => x.key === "character")!;
      expect(back).toMatchObject({ aliases: ["Reed, Ava"], summary: 'Says "no"', canon: "Draft", authorNotes: "line one\nline two", typeId: character.id });
      expect(back.fields).toEqual({ [character.fields.find((x) => x.label === "Occupation")!.id]: "Bell: tuner" });
      expect((await linksOf(other.db, back.id)).map((l) => [l.origin, l.relation, l.entry.title, l.note]).sort()).toEqual([
        ["field", "home world", "Thresh: the 2nd?", ""], ["manual", "causes", "thresh  the 2nd", "by accident"], ["mention", "mentions", "Thresh: the 2nd?", ""], ["mention", "mentions", "thresh  the 2nd", ""],
      ]);
      expect((await tagsOf(other.db, [back.id])).map((x) => x.name)).toEqual(["bells, broken", "crew"]);
      expect(back.imageId).toBeTruthy();
      expect([...assetsIn(back.body)]).toEqual([back.imageId]);
      expect(back.bodyText).toBe("Early life\nLeft Thresh: the 2nd? for a word.");
    } finally { await other.pool.end(); }
  });

  it("says so when a stored file is missing, and still finishes", async () => {
    const image = await createAsset(t.db, universeId, { name: "lost.png", data: png(2, 2) });
    await rm(join(folder, image.path!));
    const files = await unzip(zipStream(await exportFiles(t.db)));
    expect(strFromU8(files["MISSING FILES.txt"])).toContain("files/lost.png");
  });
});

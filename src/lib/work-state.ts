import type { WorkData, WorkPart } from "@/server/world/work";
import type { WorkChange } from "@/server/world/work-schemas";

const sorted = (parts: WorkPart[]) => [...parts].sort((a, b) => a.position - b.position);
export const childrenOf = (s: Pick<WorkData, "parts">, id: string, key?: string | string[]) => sorted(s.parts.filter((p) => p.parentId === id && (!key || (Array.isArray(key) ? key.includes(p.key ?? "") : p.key === key))));
/** A part and everything inside it, in reading order. */
export function treeOf(s: Pick<WorkData, "parts">, id: string): WorkPart[] {
  const by = Map.groupBy(sorted(s.parts), (p) => p.parentId), out: WorkPart[] = [], seen = new Set<string>();
  const visit = (p: WorkPart) => { if (seen.has(p.id)) return; seen.add(p.id); out.push(p); by.get(p.id)?.forEach(visit); };
  const root = s.parts.find((p) => p.id === id); if (root) visit(root);
  return out;
}
export const depthOf = (s: Pick<WorkData, "parts">, part: WorkPart, root: string) => { let d = 0; for (let p: WorkPart | undefined = part; p && p.parentId && p.parentId !== root && d < 60; d++) p = s.parts.find((x) => x.id === p!.parentId); return d; };
export const wordsIn = (s: Pick<WorkData, "parts">, id: string) => treeOf(s, id).reduce((n, p) => n + p.words, 0);

function place(parts: WorkPart[], id: string, parentId: string, index: number) {
  const there = sorted(parts.filter((p) => p.parentId === parentId && p.id !== id)).map((p) => p.id); there.splice(Math.min(index, there.length), 0, id);
  return parts.map((p) => { const at = there.indexOf(p.id); return at < 0 ? p : { ...p, parentId, position: at }; });
}
const blank = { summary: "", imageId: null, canon: "Draft" as const, accent: null, icon: null, times: {}, work: {}, words: 0, version: 1, flags: 0, position: 0 };

/** The piece as it will be once the server has made this change. */
export function applyWork(s: WorkData, c: WorkChange, typeIdOf: (key: string) => string | undefined): WorkData {
  switch (c.op) {
    case "part.add": {
      if (s.parts.some((p) => p.id === c.id)) return s;
      const part: WorkPart = { ...blank, id: c.id, typeId: typeIdOf(c.type) ?? "", key: c.type, title: c.title, fields: c.fields ?? {}, links: c.links ?? {}, parentId: c.parentId };
      return { ...s, parts: place([...s.parts, part], c.id, c.parentId, c.index ?? Infinity) };
    }
    case "parts.add": {
      const at = 1 + Math.max(-1, ...s.parts.filter((p) => p.parentId === c.parentId).map((p) => p.position)), have = new Set(s.parts.map((p) => p.id)), typeId = typeIdOf(c.type) ?? "";
      return { ...s, parts: [...s.parts, ...c.items.filter((i) => !have.has(i.id)).map((i, n): WorkPart => ({ ...blank, id: i.id, typeId, key: c.type, title: i.title, summary: i.summary, fields: i.fields ?? {}, links: {}, parentId: c.parentId, position: at + n }))] };
    }
    case "part.move": return treeOf(s, c.id).some((p) => p.id === c.parentId) ? s : { ...s, parts: place(s.parts, c.id, c.parentId, c.index) };
    case "part.copy": {
      const from = s.parts.find((p) => p.id === c.id); if (!from?.parentId || s.parts.some((p) => p.id === c.newId)) return s;
      const at = childrenOf(s, from.parentId).findIndex((p) => p.id === c.id);
      return { ...s, parts: place([...s.parts, { ...from, id: c.newId, title: c.title, version: 1, flags: 0 }], c.newId, from.parentId, at + 1) };
    }
    case "part.remove": { const gone = new Set(treeOf(s, c.id).map((p) => p.id)); return { ...s, parts: s.parts.filter((p) => !gone.has(p.id)) }; }
    case "pick.save": return { ...s, picks: s.picks.map((p) => (p.id === c.id ? { ...p, note: c.note ?? p.note, spot: c.spot ?? p.spot } : p)) };
    case "pick.order": { const at = (id: string) => c.ids.indexOf(id), own = s.picks.filter((p) => p.sourceId === c.sourceId && p.slot === c.slot); return { ...s, picks: [...s.picks.filter((p) => !own.includes(p)), ...own.sort((a, b) => at(a.id) - at(b.id))] }; }
    case "pick.remove": return { ...s, picks: s.picks.filter((p) => p.id !== c.id) };
    // What these bring back or add is only known to the server.
    case "part.restore": case "pick.restore": case "pick.add": return s;
  }
}
/** Changes the server has to describe before they can be shown. */
export const needsReading = (c: WorkChange) => ["part.restore", "pick.restore", "pick.add", "part.copy"].includes(c.op) || (c.op === "part.add" && Boolean(c.links));
/** The parts a change makes or needs, so nothing is saved to one that isn't there yet. */
export const makes = (c: WorkChange, id: string) => (c.op === "parts.add" ? c.items.some((i) => i.id === id) : c.op === "part.add" || c.op === "part.restore" ? c.id === id : c.op === "part.copy" && c.newId === id);

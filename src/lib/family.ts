/** Family trees. People stand in rows by generation; a couple stands side by side with their children below. */
export type Kin = { id: string };
export type Bond = { kind: "parent" | "partner"; /** For `parent`: the parent */ a: string; b: string };
export type Placed = { id: string; row: number; x: number };
export type Union = { id: string; parents: string[]; children: string[]; row: number };
export type Tree = { people: Placed[]; unions: Union[]; rows: number; width: number };

/** Everyone tied to these people by blood or marriage, nearest first, so a limit cuts off the farthest. */
export function kinOf(starts: string[], bonds: Bond[], limit = 400): Set<string> {
  const beside = new Map<string, string[]>(), join = (a: string, b: string) => { const l = beside.get(a); if (l) l.push(b); else beside.set(a, [b]); };
  for (const { a, b } of bonds) { join(a, b); join(b, a); }
  const found = new Set(starts), queue = [...found];
  for (let i = 0; i < queue.length && found.size < limit; i++) for (const n of beside.get(queue[i]) ?? []) if (!found.has(n) && found.size < limit) { found.add(n); queue.push(n); }
  return found;
}

export function familyTree(ids: string[], all: Bond[]): Tree {
  const known = new Set(ids), bonds = all.filter((b) => known.has(b.a) && known.has(b.b) && b.a !== b.b);
  const up = new Map<string, Set<string>>(ids.map((i) => [i, new Set()])), down = new Map<string, Set<string>>(ids.map((i) => [i, new Set()])), partners = new Map<string, Set<string>>(ids.map((i) => [i, new Set()]));
  // Someone can't be their own ancestor. A link that would say so is left out rather than drawn in circles.
  const above = (from: string, to: string) => { const seen = new Set([from]), todo = [from]; while (todo.length) { const x = todo.pop()!; if (x === to) return true; for (const p of up.get(x)!) if (!seen.has(p)) { seen.add(p); todo.push(p); } } return false; };
  for (const { kind, a, b } of bonds) { if (kind === "partner") { partners.get(a)!.add(b); partners.get(b)!.add(a); } else if (!above(a, b)) { up.get(b)!.add(a); down.get(a)!.add(b); } }

  // Rows: children go below both parents and partners share a row. Repeated until nothing moves, with a limit for families that marry across generations.
  const row = new Map(ids.map((i) => [i, 0]));
  for (let round = 0, moved = true; moved && round < ids.length * 2 + 2; round++) {
    moved = false;
    const lower = (i: string, to: number) => { if (row.get(i)! < to) { row.set(i, to); moved = true; } };
    for (const i of ids) { for (const p of up.get(i)!) lower(i, row.get(p)! + 1); if (round <= ids.length) for (const p of partners.get(i)!) if (!above(i, p) && !above(p, i)) lower(i, row.get(p)!); }
  }
  // Someone with no parents here stands just above their first child instead of at the very top.
  for (const i of [...ids].sort((a, b) => row.get(b)! - row.get(a)!)) if (!up.get(i)!.size && down.get(i)!.size && ![...partners.get(i)!].some((p) => up.get(p)!.size)) { const to = Math.min(...[...down.get(i)!].map((c) => row.get(c)!)) - 1, mates = [...partners.get(i)!]; if (to > row.get(i)! && mates.every((m) => !up.get(m)!.size && [...down.get(m)!].every((c) => row.get(c)! > to))) for (const m of [i, ...mates]) row.set(m, to); }
  const first = Math.min(0, ...row.values()), base = ids.length ? Math.min(...row.values()) : 0; for (const i of ids) row.set(i, row.get(i)! - base + first);

  const unions = new Map<string, Union>(), key = (list: string[]) => [...list].sort().join("+");
  for (const i of ids) { const p = [...up.get(i)!]; if (p.length) { const k = key(p), u = unions.get(k) ?? { id: k, parents: p, children: [], row: Math.max(...p.map((x) => row.get(x)!)) }; u.children.push(i); unions.set(k, u); } }
  for (const i of ids) for (const p of partners.get(i)!) { const k = key([i, p]); if (!unions.has(k)) unions.set(k, { id: k, parents: [i, p], children: [], row: Math.max(row.get(i)!, row.get(p)!) }); }

  // Each row is made of blocks: people who are partners stand together. Blocks are sorted by where their family is, down the page and back up.
  const rows = Math.max(0, ...row.values()) + (ids.length ? 1 : 0), blocks: string[][][] = Array.from({ length: rows }, () => []), placed = new Set<string>();
  const birth = new Map(ids.map((i, n) => [i, n]));
  for (const i of ids) {
    if (placed.has(i)) continue;
    const group = [i]; placed.add(i);
    for (let n = 0; n < group.length; n++) for (const p of partners.get(group[n])!) if (!placed.has(p) && row.get(p) === row.get(i)) { placed.add(p); if (n === 0 && group.length % 2 === 0 && group.length > 1) group.unshift(p); else group.push(p); }
    blocks[row.get(i)!].push(group);
  }
  const x = new Map<string, number>(), spread = (r: number) => { let at = 0; for (const g of blocks[r]) { for (const i of g) x.set(i, at++); at += 0.5; } };
  for (let r = 0; r < rows; r++) spread(r);
  const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
  const sort = (r: number, near: (i: string) => Set<string>) => { const of = new Map(blocks[r].map((g) => [g, mean(g.flatMap((i) => [...near(i)].map((n) => x.get(n)!)))])); blocks[r] = blocks[r].map((g, n) => ({ g, n, at: of.get(g) })).sort((a, b) => (a.at === null || b.at === null || a.at === undefined || b.at === undefined ? a.n - b.n : a.at - b.at || birth.get(a.g[0])! - birth.get(b.g[0])!)).map((b) => b.g); spread(r); };
  for (let pass = 0; pass < 6; pass++) { for (let r = 1; r < rows; r++) sort(r, (i) => up.get(i)!); for (let r = rows - 2; r >= 0; r--) sort(r, (i) => down.get(i)!); }
  // Then slide whole blocks toward their family without passing a neighbor.
  const slide = (r: number, near: (i: string) => Set<string>) => {
    const want = blocks[r].map((g) => { const at = mean(g.flatMap((i) => { const m = mean([...near(i)].map((n) => x.get(n)!)); return m === null ? [] : [m - g.indexOf(i)]; })); return at ?? x.get(g[0])!; });
    // Neighbors that want the same place share it: they are pressed together around the middle of what they want.
    const heaps: { from: number; to: number; at: number; size: number }[] = [];
    blocks[r].forEach((g, n) => { let h = { from: n, to: n, at: want[n], size: g.length + 0.5 }; while (heaps.length && heaps.at(-1)!.at + heaps.at(-1)!.size > h.at) { const l = heaps.pop()!, a = l.to - l.from + 1, b = h.to - h.from + 1; h = { from: l.from, to: h.to, at: (l.at * a + (h.at - l.size) * b) / (a + b), size: l.size + h.size }; } heaps.push(h); });
    for (const h of heaps) { let at = h.at; for (let n = h.from; n <= h.to; n++) { for (const i of blocks[r][n]) x.set(i, at++); at += 0.5; } }
  };
  for (let pass = 0; pass < 8; pass++) { for (let r = 1; r < rows; r++) slide(r, (i) => up.get(i)!); for (let r = rows - 2; r >= 0; r--) slide(r, (i) => down.get(i)!); }
  const left = ids.length ? Math.min(...x.values()) : 0, people = ids.map((id) => ({ id, row: row.get(id)!, x: x.get(id)! - left }));
  return { people, unions: [...unions.values()], rows, width: ids.length ? Math.max(...people.map((p) => p.x)) + 1 : 0 };
}

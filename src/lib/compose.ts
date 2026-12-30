import { covers, rangeOf, startOf, type FullCalendar } from "./calendar";
import { canonShown, importanceOf, inView, JOURNEYS, LINES, GUIDES, EVENTS, lookOf, nowOf, plainPath, shipShown, typeLayer, type Guide, type Look, type MapObject, type PathLook, type Vec, type ViewData } from "./map";
import { along, curve, distance, measure, memberBlobs, placer, roads, routeBetween, type Measured } from "./space";
import { daysInYear, onLine, timetable, whereabouts, type Leg } from "./travel";
import type { MapData } from "@/server/world/map";

export type BodyItem = { id: string; entryId: string; label: string; look: Look; importance: number; flagged: boolean };
export type PathItem = { id: string; entryId: string; label: string; look: PathLook; /** Which buffer it is drawn in */ group: string; line: Vec[]; /** How much of it is drawn, 0 to 1 */ shown: number; tone: number; /** Works the curve out again from where its ends are now */ again?: () => Vec[]; /** Its ends move by themselves */ moving?: boolean; drawn: boolean };
export type RegionItem = { id: string; entryId: string; label: string; look: Look; draw: "cloud" | "hull"; blobs: { at: Vec; r: number }[]; center: Vec; reach: number };
export type Mover = { id: string; entryId: string; label: string; look: Look; importance: number; where: (seconds: number) => { at: Vec; facing: Vec } | null };
export type Pulse = { id: string; label: string; on: string };
export type Model = {
  bodies: BodyItem[]; paths: PathItem[]; regions: RegionItem[]; movers: Mover[]; pulses: Pulse[]; guides: Guide[];
  place: ReturnType<typeof placer>; tint: string | null; entryOf: Map<string, string>;
};
export type Kinds = Map<string, { key: string; mapLook: Partial<Look> | null; accent: string }>;

const travelLook: PathLook = { ...plainPath, color: "text", width: 0.06, dash: 0.25, gap: 0.25, glow: 0.3 }, lineLook: PathLook = { ...plainPath, color: "teal", width: 0.07, glow: 0.3 };
export const allOfTime = null;

/** Turns pages, placement, the chosen view and a moment in time into what there is to draw. */
export function compose(data: MapData, kinds: Kinds, calendar: FullCalendar, view: ViewData, viewId: string | null, at: number | null): Model {
  const entries = new Map(data.entries.map((e) => [e.id, e])), kindOf = (entryId: string) => kinds.get(entries.get(entryId)?.typeId ?? ""), off = (layer: string) => view.hiddenLayers.includes(layer);
  const now = new Map(data.objects.map((o) => [o.id, nowOf(calendar, entries.get(o.entryId)?.times ?? {}, o.states, at)])), known = (id: string) => { const e = entries.get(id); return Boolean(e && canonShown(e.canon, view.canon)); }, there = (o: MapObject) => known(o.entryId) && now.get(o.id)!.there;
  const place = placer([...data.objects.map((o) => ({ ...o, at: now.get(o.id)!.at ?? o.at })), ...data.ghosts]), spots = new Map(place.place(0));
  const shown = (o: MapObject) => there(o) && inView(o, entries.get(o.entryId)!.typeId, view, viewId), nameOf = (o: MapObject) => view.labels[o.id] ?? now.get(o.id)!.label ?? entries.get(o.entryId)!.title;
  const look = (o: MapObject): Look => { const e = entries.get(o.entryId)!, k = kindOf(o.entryId), base = lookOf(k?.mapLook ?? (k ? { color: k.accent } : null), o.look, now.get(o.id)!.look); return e.accent && !o.look.color && !now.get(o.id)!.look.color ? { ...base, color: e.accent } : base; };

  const bodyOf = new Map<string, string>(); // The first place of each page
  for (const o of data.objects) if (o.shape === "body" && !bodyOf.has(o.entryId)) bodyOf.set(o.entryId, o.id);

  /* Paths */
  const styles = new Map(data.styles.map((s) => [s.id, s])), paths: PathItem[] = [], pathOf = new Map<string, Measured>();
  const pointsOf = (o: MapObject, spot: (id: string) => Vec | undefined) => o.points.map((p) => (p.on ? spot(p.on) : undefined) ?? p.at);
  const drawnPaths = data.objects.filter((o) => o.shape === "path" && o.points.length > 1 && there(o)).map((o) => ({ o, id: o.id, points: o.points, ...curve(pointsOf(o, (id) => spots.get(id))) }));
  for (const { o, line } of drawnPaths) {
    const range = kindOf(o.entryId)?.key === "journey" ? rangeOf(calendar, entries.get(o.entryId)!.times) : null, style = o.styleId ? styles.get(o.styleId) : undefined;
    pathOf.set(o.id, measure(line));
    if (!shown(o)) continue;
    const own = now.get(o.id)!.look, base: PathLook = style ?? (range ? travelLook : { ...plainPath, color: entries.get(o.entryId)!.accent ?? kindOf(o.entryId)?.accent ?? plainPath.color }), color = own.color ?? o.look.color, moving = o.points.some((p) => p.on && place.moves.has(p.on));
    paths.push({
      id: o.id, entryId: o.entryId, label: nameOf(o), look: color ? { ...base, color } : base, group: `${o.styleId ?? "plain"}${color ?? base.color}`, line, tone: 1, drawn: true,
      shown: at !== null && range && Number.isFinite(range[0]) && Number.isFinite(range[1]) ? Math.min(1, Math.max(0, (at - range[0]) / (range[1] - range[0] || 1))) : 1,
      again: o.points.some((p) => p.on) ? () => curve(pointsOf(o, (id) => place.at.get(id))).line : undefined, moving,
    });
  }
  const net = roads(drawnPaths);

  /* Regions */
  const regions: RegionItem[] = data.objects.filter((o) => o.shape === "region" && o.region && shown(o)).flatMap((o) => {
    const r = o.region!, members = (data.members[o.entryId] ?? []).flatMap((m) => { const id = bodyOf.get(m.id), b = id ? data.objects.find((x) => x.id === id) : undefined; return b && there(b) ? [spots.get(b.id)!] : []; });
    const blobs = r.from === "shape" ? r.blobs : memberBlobs(members, r.reach);
    if (!blobs.length) return [];
    const all = blobs.reduce((n, b) => n + b.r, 0), center = [0, 1, 2].map((i) => blobs.reduce((n, b) => n + b.at[i] * b.r, 0) / all) as Vec;
    return [{ id: o.id, entryId: o.entryId, label: nameOf(o), look: { ...look(o), color: now.get(o.id)!.look.color ?? o.look.color ?? entries.get(o.entryId)!.accent ?? kindOf(o.entryId)?.accent ?? "violet" }, draw: r.draw, blobs, center, reach: Math.max(...blobs.map((b) => distance(b.at, center) + b.r)) }];
  });

  /* Journeys and lines: a way through several places, and who is on it */
  type Way = { line: Measured; ends: number[]; stops: string[] };
  const wayThrough = (stops: string[]): Way => {
    const line: Vec[] = [], ends = [0];
    for (let i = 1; i < stops.length; i++) { const leg = routeBetween(net, stops[i - 1], stops[i]) ?? curve([spots.get(stops[i - 1])!, spots.get(stops[i])!]).line; line.push(...(line.length ? leg.slice(1) : leg)); ends.push(line.length - 1); }
    const m = measure(line.length ? line : [spots.get(stops[0])!]);
    return { line: m, ends: ends.map((e) => m.far[e] ?? 0), stops };
  };
  const shift = (id: string): Vec => { const a = place.at.get(id), b = spots.get(id); return a && b ? [a[0] - b[0], a[1] - b[1], a[2] - b[2]] : [0, 0, 0]; };
  /** A place between two stops. If the stops have moved round their orbits, the traveller leans the same way. */
  const between = (w: Way, from: number, to: number, share: number) => {
    const a = w.ends[from], b = w.ends[to], p = along(w.line, w.line.length ? (a + (b - a) * share) / w.line.length : 0), s = shift(w.stops[from]), e = shift(w.stops[to]), back = to < from ? -1 : 1;
    return { at: p.at.map((v, i) => v + s[i] + (e[i] - s[i]) * share) as Vec, facing: p.facing.map((v) => v * back) as Vec };
  };
  const beside = (id: string, seed: number) => (seconds: number) => { const p = place.at.get(id), turn = seed * 2.4 + seconds * 0.15; return p ? { at: [p[0] + Math.cos(turn) * 1.3, p[1] + 0.3, p[2] + Math.sin(turn) * 1.3] as Vec, facing: [-Math.sin(turn), 0, Math.cos(turn)] as Vec } : null; };

  const people = new Map([...data.people.map((p) => [p.id, p] as const)]), ships = new Map(data.ships.map((s) => [s.id, s])), movers: Mover[] = [], begun = new Map<string, { since: number; where: Mover["where"] }>();
  for (const j of data.journeys) {
    const e = entries.get(j.id);
    if (!e || !known(j.id)) continue;
    const calls = j.calls.filter((c) => bodyOf.has(c.placeId)), legs: Leg[] = timetable(calendar, calls), own = drawnPaths.find((d) => d.o.entryId === j.id), range = rangeOf(calendar, e.times);
    let where: Mover["where"] | null = null, since = -Infinity, until = Infinity;
    if (calls.length > 1) {
      const way = wayThrough(calls.map((c) => bodyOf.get(c.placeId)!)), here = at !== null && legs.length ? whereabouts(legs, at) : null, last = calls.length - 1;
      if (at !== null && legs.length) { since = legs[0].in; until = legs[last].out; if (here) where = () => between(way, here.stop, Math.min(last, here.stop + 1), here.share); }
      const reached = here ? way.ends[here.stop] + (way.ends[Math.min(last, here.stop + 1)] - way.ends[here.stop]) * here.share : 0;
      if (!off(JOURNEYS) && !off(typeLayer(e.typeId)) && (at === null || !legs.length || here)) paths.push({ id: `journey:${j.id}`, entryId: j.id, label: e.title, look: travelLook, group: "journeys", line: way.line.line, shown: at === null || !legs.length ? 1 : way.line.length ? reached / way.line.length : 0, tone: at !== null && at > until ? 0.35 : 1, drawn: false });
    } else if (own && at !== null && range && Number.isFinite(range[0]) && Number.isFinite(range[1]) && at >= range[0]) {
      const m = pathOf.get(own.id)!, share = Math.min(1, (at - range[0]) / (range[1] - range[0] || 1));
      since = range[0]; until = range[1]; where = () => along(m, share);
    }
    if (!where || at === null || at < since) continue;
    for (const id of j.who) {
      if (ships.has(id)) { if ((begun.get(id)?.since ?? -Infinity) <= since) begun.set(id, { since, where }); continue; }
      const p = people.get(id);
      if (p && at <= until && !off(JOURNEYS)) movers.push({ id: `${j.id}:${id}`, entryId: id, label: p.title, look: { ...lookOf(null, {}), size: 0.35, color: p.accent ?? "teal", glow: 1.4 }, importance: 4, where });
    }
  }
  for (const l of data.lines) {
    const e = entries.get(l.id), stops = l.stops.flatMap((s) => bodyOf.get(s) ?? []);
    if (!e || !known(l.id) || stops.length < 2 || (at !== null && !covers(rangeOf(calendar, e.times), at))) continue;
    const way = wayThrough(l.loop ? [...stops, stops[0]] : stops), crew = l.ships.filter((s) => at === null || covers(rangeOf(calendar, { from: s.starts ?? undefined, to: s.ends ?? undefined }), at)), days = at === null ? 0 : at * daysInYear(calendar);
    if (!off(LINES) && !off(typeLayer(e.typeId)) && !drawnPaths.some((d) => d.o.entryId === l.id)) paths.push({ id: `line:${l.id}`, entryId: l.id, label: e.title, look: { ...lineLook, color: e.accent ?? lineLook.color }, group: `lines${e.accent ?? ""}`, line: way.line.line, shown: 1, tone: 1, drawn: false });
    crew.forEach((s, i) => {
      if (begun.has(s.id)) return; // A voyage of its own takes a ship off its line
      const go = { stops: stops.length, legs: l.legs, every: l.every, loop: l.loop };
      // A year is too coarse to say which day it is, so ships keep moving through the days while you look.
      begun.set(s.id, { since: -Infinity, where: (seconds) => { const on = onLine(go, i, crew.length, days + seconds * 0.4); if (!on) return null; const back = on.to === 0 && l.loop ? stops.length : on.to; return between(way, on.from, back, on.share); } });
    });
  }

  const shipsOff = new Set<string>();
  data.ships.forEach((s, i) => {
    const e = entries.get(s.id);
    if (!e || !known(s.id)) return;
    const own = bodyOf.get(s.id), object = own ? data.objects.find((o) => o.id === own) : undefined, trip = begun.get(s.id), home = s.homeId ? bodyOf.get(s.homeId) : undefined;
    const alive = at === null || covers(rangeOf(calendar, e.times), at), wanted = alive && shipShown(s, view.ships) && !off(typeLayer(e.typeId)) && (!object || shown(object));
    if (!wanted || trip) shipsOff.add(own ?? "");
    const where = trip?.where ?? (!own && home && there(data.objects.find((o) => o.id === home)!) ? beside(home, i) : null);
    if (!wanted || !where) return;
    const l = object ? look(object) : lookOf(kindOf(s.id)?.mapLook, e.accent ? { color: e.accent } : {});
    movers.push({ id: object?.id ?? `ship:${s.id}`, entryId: s.id, label: (object && view.labels[object.id]) ?? e.title, look: l, importance: importanceOf("body", l), where });
  });

  const bodies = data.objects.filter((o) => o.shape === "body" && !shipsOff.has(o.id) && shown(o)).map((o): BodyItem => { const l = look(o); return { id: o.id, entryId: o.entryId, label: nameOf(o), look: l, importance: importanceOf("body", l), flagged: entries.get(o.entryId)!.flagged }; });
  const visible = new Set(bodies.map((b) => b.id));
  const pulses = at === null || off(EVENTS) ? [] : data.events.flatMap((ev) => {
    const e = entries.get(ev.id), range = e && rangeOf(calendar, e.times, true);
    return e && known(ev.id) && range && startOf(calendar, e.times.from) !== null && covers([range[0], Math.max(range[1], range[0] + 1)], at) ? ev.places.flatMap((p) => { const id = bodyOf.get(p); return id && visible.has(id) ? [{ id: ev.id, label: e.title, on: id }] : []; }) : [];
  });
  return { bodies, paths, regions, movers, pulses, guides: off(GUIDES) ? [] : data.settings.guides, place, tint: view.tint, entryOf: new Map(data.objects.map((o) => [o.id, o.entryId])) };
}

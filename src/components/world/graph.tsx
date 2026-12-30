"use client";

import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { GraphData } from "@/server/world/search";
import { useWorld } from "./context";

type Node = GraphData["nodes"][number] & SimulationNodeDatum & { r: number; color: string };
type Edge = SimulationLinkDatum<Node> & { source: Node; target: Node };

/** Pages as points of light, links as lines between them. Drag to move, scroll to zoom, click to open. */
export function Graph({ data, center, label, className, find = "" }: { data: GraphData; center?: string; label: string; className?: string; find?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), router = useRouter(), { lookOf } = useWorld(), look = useRef(lookOf), finding = useRef(find), redraw = useRef(() => {});
  useEffect(() => { look.current = lookOf; });
  useEffect(() => { finding.current = find.trim().toLowerCase(); redraw.current(); }, [find]);
  useEffect(() => {
    const el = canvas.current, g = el?.getContext("2d");
    if (!el || !g) return;
    const css = getComputedStyle(document.documentElement), token = (n: string) => css.getPropertyValue(`--color-${n}`).trim(), still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ink = { line: token("control"), text: token("text"), muted: token("muted"), back: token("canvas") }, font = getComputedStyle(el).fontFamily, size = parseFloat(css.getPropertyValue("--text-ui-xs"));
    const nodes: Node[] = data.nodes.map((n) => ({ ...n, r: 4 + Math.min(10, Math.sqrt(n.degree) * 2) + (n.id === center ? 4 : 0), color: token(look.current(n).accent) })), byId = new Map(nodes.map((n) => [n.id, n]));
    const edges = data.edges.flatMap((e) => { const source = byId.get(e.source), target = byId.get(e.target); return source && target ? [{ source, target } as Edge] : []; });
    const near = new Map<Node, Set<Node>>(nodes.map((n) => [n, new Set([n])]));
    for (const e of edges) { near.get(e.source)!.add(e.target); near.get(e.target)!.add(e.source); }
    const byRank = [...nodes].sort((a, b) => b.r - a.r);
    let w = 0, h = 0, k = 1, x = 0, y = 0, hover: Node | null = null, frame = 0;

    const draw = () => {
      frame = 0;
      const q = finding.current, lit = (n: Node) => (hover ? near.get(hover)!.has(n) : q ? n.title.toLowerCase().includes(q) : true), ratio = window.devicePixelRatio || 1;
      g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h);
      g.translate(w / 2 + x, h / 2 + y); g.scale(k, k);
      g.lineWidth = 1 / k; g.strokeStyle = ink.line;
      for (const e of edges) { g.globalAlpha = hover ? (e.source === hover || e.target === hover ? 0.9 : 0.08) : q ? 0.12 : 0.4; g.beginPath(); g.moveTo(e.source.x!, e.source.y!); g.lineTo(e.target.x!, e.target.y!); g.stroke(); }
      for (const n of nodes) {
        const on = lit(n);
        g.globalAlpha = on ? 0.16 : 0.03; g.fillStyle = n.color; g.beginPath(); g.arc(n.x!, n.y!, n.r * 2, 0, 7); g.fill();
        g.globalAlpha = on ? 1 : 0.2; g.beginPath(); g.arc(n.x!, n.y!, n.r, 0, 7); g.fill();
      }
      g.font = `${size / k}px ${font}`; g.textAlign = "center"; g.textBaseline = "top"; g.lineJoin = "round";
      // The most connected are named first; a name that would land on another is left out until you zoom or point.
      const taken: [number, number, number, number][] = [];
      for (const n of hover ? [hover, ...byRank.filter((x) => x !== hover)] : byRank) {
        // Names fade out as you pull away, except for the well-connected and whatever you point at.
        const named = lit(n) && (hover || q ? true : k > 0.9 || n.r * k > 8 || nodes.length < 40);
        if (!named) continue;
        g.globalAlpha = 1; g.strokeStyle = ink.back; g.lineWidth = 4 / k; g.fillStyle = n === hover || n.id === center ? ink.text : ink.muted;
        const t = n.title.length > 32 ? `${n.title.slice(0, 30)}…` : n.title, half = g.measureText(t).width / 2, top = n.y! + n.r + 4 / k, box: (typeof taken)[number] = [n.x! - half, top, n.x! + half, top + size / k];
        if (n !== hover && taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
        taken.push(box); g.strokeText(t, n.x!, n.y! + n.r + 4 / k); g.fillText(t, n.x!, n.y! + n.r + 4 / k);
      }
      g.globalAlpha = 1;
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(draw); };
    redraw.current = ask;
    const sim = forceSimulation(nodes).force("link", forceLink<Node, Edge>(edges).distance(center ? 90 : 70).strength(0.5)).force("push", forceManyBody().strength(center ? -260 : -160).distanceMax(500)).force("center", forceCenter()).force("x", forceX(0).strength(0.05)).force("y", forceY(0).strength(0.05)).force("apart", forceCollide<Node>((n) => n.r + (nodes.length < 40 ? 34 : 6))).on("tick", ask);
    const fit = () => {
      if (!nodes.length || !w) return;
      const xs = nodes.map((n) => n.x!), ys = nodes.map((n) => n.y!), left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
      k = Math.min(1.4, Math.max(0.15, Math.min(w / (right - left + 160), h / (bottom - top + 120)))); x = -k * (left + right) / 2; y = -k * (top + bottom) / 2;
    };
    // Settled before the first frame, so the picture never lurches; dragging still moves it live.
    sim.stop(); sim.tick(still || nodes.length > 1500 ? 160 : 260);
    const watch = new ResizeObserver(() => { const first = !w; w = el.clientWidth; h = el.clientHeight; const r = window.devicePixelRatio || 1; el.width = w * r; el.height = h * r; if (first) fit(); draw(); });
    watch.observe(el);

    const spot = (e: PointerEvent | WheelEvent) => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; };
    const at = (px: number, py: number) => { const gx = (px - w / 2 - x) / k, gy = (py - h / 2 - y) / k; let best: Node | null = null, d = Infinity; for (const n of nodes) { const v = Math.hypot(n.x! - gx, n.y! - gy); if (v < Math.max(n.r + 4, 12 / k) && v < d) { best = n; d = v; } } return best; };
    const zoom = (px: number, py: number, by: number) => { const next = Math.min(4, Math.max(0.1, k * by)), cx = px - w / 2, cy = py - h / 2; x = cx - (cx - x) * (next / k); y = cy - (cy - y) * (next / k); k = next; ask(); };
    const held = new Map<number, readonly [number, number]>(); let grabbed: Node | null = null, moved = 0;
    const down = (e: PointerEvent) => { el.setPointerCapture(e.pointerId); const p = spot(e); held.set(e.pointerId, p); moved = 0; grabbed = held.size === 1 ? at(...p) : null; };
    const move = (e: PointerEvent) => {
      const p = spot(e), last = held.get(e.pointerId);
      if (!last) { const n = at(...p); if (n !== hover) { hover = n; el.style.cursor = n ? "pointer" : "grab"; ask(); } return; }
      const dx = p[0] - last[0], dy = p[1] - last[1]; moved += Math.abs(dx) + Math.abs(dy);
      const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
      if (other) { const before = Math.hypot(last[0] - other[0], last[1] - other[1]), after = Math.hypot(p[0] - other[0], p[1] - other[1]); if (before) zoom(other[0], other[1], after / before); }
      else if (grabbed) { if (moved > 4) { grabbed.fx = (p[0] - w / 2 - x) / k; grabbed.fy = (p[1] - h / 2 - y) / k; if (still) { grabbed.x = grabbed.fx; grabbed.y = grabbed.fy; ask(); } else sim.alphaTarget(0.2).restart(); } }
      else { x += dx; y += dy; ask(); }
      held.set(e.pointerId, p);
    };
    const up = (e: PointerEvent) => { held.delete(e.pointerId); if (grabbed) { if (moved <= 4 && e.type === "pointerup") router.push(`/e/${grabbed.id}`); grabbed.fx = grabbed.fy = null; sim.alphaTarget(0); grabbed = null; } };
    const wheel = (e: WheelEvent) => { if (center && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(...spot(e), Math.exp(-e.deltaY * 0.0015)); };
    const out = () => { if (hover) { hover = null; ask(); } };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("pointerleave", out); el.addEventListener("wheel", wheel, { passive: false });
    return () => { sim.stop(); watch.disconnect(); cancelAnimationFrame(frame); redraw.current = () => {}; el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("pointerleave", out); el.removeEventListener("wheel", wheel); };
  }, [data, center, router]);
  return <canvas ref={canvas} role="img" aria-label={label} className={`block w-full touch-none font-ui ${className ?? ""}`} />;
}

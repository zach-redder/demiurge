import CameraControls from "camera-controls";
import * as THREE from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import type { Model, PathItem, RegionItem } from "@/lib/compose";
import { cloudKinds, labelReach, type Camera, type Guide, type Look, type Orbit, type PathLook, type Vec } from "@/lib/map";
import { along, dice, measure, orbitLine, scatter, type Measured } from "@/lib/space";
import type { MapObject } from "@/lib/map";
import { dust, picture, ribbon, ring, shell, sky, solid, sphere } from "./shaders";
import { cloudFor, glowOf, meshes, meshFor, type MeshName } from "./shapes";

CameraControls.install({ THREE });
// Colors are the design tokens' own values from start to finish, so three.js mustn't convert them.
THREE.ColorManagement.enabled = false;

export type Hit = { id: string; entryId: string; kind: "body" | "mover" | "region" | "path" | "pulse" };
/** Something to grab: a point of a path, a ball of a region, or the height of an object. */
export type Handle = { id: string; at: Vec; label: string; kind: "point" | "height" };
export type SceneEvents = {
  hover: (hit: Hit | null, x: number, y: number) => void;
  click: (hit: Hit | null, spot: Vec | null, shift: boolean) => void;
  double: (hit: Hit) => void;
  /** An object was pulled to a new place, measured from its parent when it has one. */
  drag: (id: string, at: Vec, done: boolean) => void;
  handle: (id: string, at: Vec, done: boolean) => void;
  camera: () => void;
};
export type Draft = { line: Vec[]; look: PathLook } | null;
type Thing = Hit & { label: string; color: string; size: number; importance: number; at: Vec; flagged?: boolean; soft?: boolean };
type Part = { thing: Thing; look: Look; mesh?: { name: MeshName; slot: number }; ring?: number; glow?: number; alpha: number; own?: THREE.Object3D; facing?: Vec; where?: (seconds: number) => { at: Vec; facing: Vec } | null; gone?: boolean };
type Ribbon = { mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; from: Map<string, number> };

const FOV = 45, up = new THREE.Vector3(0, 1, 0), ahead = new THREE.Vector3(1, 0, 0), POOL = 70;
const v = (p: Vec) => new THREE.Vector3(...p), vec = (p: THREE.Vector3): Vec => [p.x, p.y, p.z];
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

/** The whole 3D picture. React tells it what there is; it decides when to draw. */
export class MapScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private near = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20_000); private far = new THREE.OrthographicCamera(-1, 1, 1, -1, -10_000, 10_000);
  private fly: CameraControls; private chart: CameraControls; private isFlat = false; private clock = new THREE.Timer(); private seconds = 0; private frame = 0; private dirty = true; private still: boolean; private asleep = false; private gone = false;
  private shared = { uDark: { value: new THREE.Color() }, uTime: { value: 0 }, uHaze: { value: 0.002 }, uFocus: { value: 0 }, uScale: { value: 1 }, uScreen: { value: new THREE.Vector2(1, 1) } };
  private bodies = new Map<MeshName, THREE.InstancedMesh>(); private bodyMaterials = new Map<string, THREE.ShaderMaterial>(); private glow!: THREE.Points; private stars!: THREE.Points; private skyBall!: THREE.Mesh;
  private dustMaterial: THREE.ShaderMaterial; private clouds = new Map<string, THREE.Object3D>(); private images = new Map<string, THREE.Texture>(); private ribbons = new Map<string, Ribbon>(); private orbits: THREE.LineSegments | null = null; private orbitOf: { parentId: string | null; at: Vec; start: number; line: Vec[] }[] = [];
  private grid: THREE.LineSegments; private rings: THREE.LineSegments; private drop: THREE.Line;
  private model: Model | null = null; private parts: Part[] = []; private things: Thing[] = []; private byId = new Map<string, Part>(); private paths: { item: PathItem; line: Vec[]; color: string; thing: Thing; marker?: { part: Part; line: Measured } }[] = []; private pulseParts: { on: string; slot: number; thing: Thing }[] = [];
  private pulled = new Map<string, Vec>(); private selected: string | null = null; private hovered: string | null = null; private lively = false;
  private pool: HTMLElement[] = []; private boxes: { hit: Hit; x: number; y: number; w: number; h: number }[] = []; private pen = document.createElement("canvas").getContext("2d")!; private widths = new Map<string, number>(); private drawn: { text: string; x: number; y: number; font: string; color: string }[] = [];
  private handles: { el: HTMLElement; handle: Handle }[] = []; private css = getComputedStyle(document.documentElement); private off: (() => void)[] = []; private plane = { height: 0, on: true, grid: false }; private canDrag = false; private extent = 40;
  private frames = { count: 0, since: 0, fps: 0 };

  private layer = document.createElement("div");
  constructor(private host: HTMLElement, private events: SceneEvents) {
    this.still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const canvas = this.renderer.domElement; canvas.className = "block size-full touch-none"; canvas.setAttribute("aria-hidden", "true"); host.prepend(canvas);
    this.layer.className = "pointer-events-none absolute inset-0 overflow-hidden"; this.layer.setAttribute("aria-hidden", "true"); canvas.after(this.layer);
    this.shared.uDark.value.set(this.token("canvas")); this.renderer.setClearColor(this.shared.uDark.value);
    this.dustMaterial = this.dustWith(1, 0, 0.4);
    this.near.position.set(0, 30, 60);
    this.fly = this.controls(this.near, canvas); this.chart = this.controls(this.far, canvas);
    this.fly.dollyToCursor = true; this.fly.minDistance = 0.4; this.fly.maxDistance = 6000;
    const A = CameraControls.ACTION;
    Object.assign(this.chart.mouseButtons, { left: A.TRUCK, right: A.TRUCK, middle: A.ZOOM, wheel: A.ZOOM }); Object.assign(this.chart.touches, { one: A.TOUCH_TRUCK, two: A.TOUCH_ZOOM_TRUCK, three: A.TOUCH_TRUCK });
    Object.assign(this.fly.touches, { one: A.TOUCH_ROTATE, two: A.TOUCH_DOLLY_TRUCK, three: A.TOUCH_TRUCK });
    this.chart.dollyToCursor = true; this.chart.minPolarAngle = this.chart.maxPolarAngle = 0; this.chart.minAzimuthAngle = this.chart.maxAzimuthAngle = 0; this.chart.minZoom = 0.05; this.chart.maxZoom = 400; this.chart.enabled = false;
    void this.fly.setLookAt(0, 30, 60, 0, 0, 0, false); void this.chart.setLookAt(0, 100, 0, 0, 0, 0, false);

    this.sky();
    const thin = (color: string, opacity: number) => new THREE.LineBasicMaterial({ color: this.token(color), transparent: true, opacity, depthWrite: false });
    this.grid = new THREE.LineSegments(new THREE.BufferGeometry(), thin("control", 0.28)); this.rings = new THREE.LineSegments(new THREE.BufferGeometry(), thin("control", 0.3)); this.drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), thin("brass", 0.7));
    this.drop.frustumCulled = false; this.grid.visible = this.rings.visible = this.drop.visible = false; this.scene.add(this.grid, this.rings, this.drop);
    this.pointer(canvas);

    const sized = new ResizeObserver(() => this.resize()); sized.observe(host); this.off.push(() => sized.disconnect()); this.resize();
    const seen = () => { this.asleep = document.hidden; this.clock.update(); this.ask(); }; document.addEventListener("visibilitychange", seen); this.off.push(() => document.removeEventListener("visibilitychange", seen));
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)"), hush = () => this.setStill(quiet.matches); quiet.addEventListener("change", hush); this.off.push(() => quiet.removeEventListener("change", hush));
    this.ask();
  }

  /* Colors and materials */
  private token = (name: string) => this.css.getPropertyValue(`--color-${name}`).trim() || this.css.getPropertyValue("--color-pale").trim();
  color = (c: string) => (c.startsWith("#") ? c : this.token(c));
  private tinted = (c: string) => { const tint = this.model?.tint; const base = new THREE.Color(this.color(c)); return tint ? base.lerp(new THREE.Color(this.color(tint)), 0.6) : base; };
  private material(shader: { vertexShader: string; fragmentShader: string }, uniforms: Record<string, THREE.IUniform> = {}, more: THREE.ShaderMaterialParameters = {}) { return new THREE.ShaderMaterial({ ...shader, uniforms: { ...this.shared, ...uniforms }, ...more }); }
  private dustWith(least: number, twinkle: number, core: number) { return this.material(dust, { uLeast: { value: least * this.renderer.getPixelRatio() }, uTwinkle: { value: twinkle }, uCore: { value: core } }, additive); }
  private bodyMaterial(name: MeshName) {
    const key = name === "sphere" || name === "small" ? "sphere" : name === "ring" ? "ring" : "solid";
    let m = this.bodyMaterials.get(key);
    if (!m) { m = this.material({ sphere, ring, solid }[key], {}, key === "ring" ? { ...additive, side: THREE.DoubleSide } : {}); this.bodyMaterials.set(key, m); }
    return m;
  }
  private points(at: Float32Array, size: Float32Array, color: Float32Array, material: THREE.ShaderMaterial) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("aSize", new THREE.BufferAttribute(size, 1)); g.setAttribute("aColor", new THREE.BufferAttribute(color, 4));
    return new THREE.Points(g, material);
  }
  private sky() {
    this.skyBall = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), this.material(sky, { uDusk: { value: new THREE.Color(this.token("dusk")) }, uTide: { value: new THREE.Color(this.token("tide")) } }, { side: THREE.BackSide, depthWrite: false, depthTest: false }));
    this.skyBall.frustumCulled = false; this.skyBall.renderOrder = -10;
    const roll = dice("sky"), n = 2600, at = new Float32Array(n * 3), size = new Float32Array(n), color = new Float32Array(n * 4), tones = ["text", "pale", "brass", "muted"].map((t) => new THREE.Color(this.token(t)));
    for (let i = 0; i < n; i++) { const y = roll() * 2 - 1, a = roll() * 6.2832, r = Math.sqrt(1 - y * y) * 900, c = tones[Math.floor(roll() ** 2 * 4)]; at.set([r * Math.cos(a), y * 900, r * Math.sin(a)], i * 3); size[i] = 0.7 + roll() ** 8 * 3; color.set([c.r, c.g, c.b, 0.25 + roll() * 0.6], i * 4); }
    const m = this.dustWith(1.1, 0.35, 1); m.depthTest = false; m.uniforms.uHaze = { value: 0 };
    this.stars = this.points(at, size, color, m); this.stars.frustumCulled = false; this.stars.renderOrder = -9; this.scene.add(this.skyBall, this.stars);
  }

  /* What there is */
  show(model: Model, objects: Map<string, Pick<MapObject, "parentId" | "orbit">>) {
    this.model = model; this.parts = []; this.things = []; this.byId.clear(); this.paths = []; this.pulseParts = []; this.pulled.clear();
    model.place.place(this.seconds);
    const add = (id: string, entryId: string, kind: Hit["kind"], label: string, look: Look, importance: number, more: Partial<Part> = {}, flagged = false) => {
      const thing: Thing = { id, entryId, kind, label, color: look.color, size: look.size, importance, at: [0, 0, 0], flagged }, part: Part = { thing, look, alpha: glowOf(look).alpha, ...more };
      this.parts.push(part); this.things.push(thing); this.byId.set(id, part); return part;
    };
    for (const b of model.bodies) add(b.id, b.entryId, "body", b.label, b.look, b.importance, {}, b.flagged).thing.at = model.place.at.get(b.id) ?? [0, 0, 0];
    for (const m of model.movers) add(m.id, m.entryId, "mover", m.label, m.look, m.importance, { where: m.where });

    this.buildPaths(model);
    // Sort out which mesh and which glow each thing uses, then make just enough of them.
    const need = new Map<MeshName, number>(), take = (n: MeshName) => { const i = need.get(n) ?? 0; need.set(n, i + 1); return i; }, kept = new Set<string>();
    let glows = 0;
    for (const p of this.parts) {
      const cloud = cloudKinds.includes(p.look.kind);
      if (cloud) p.own = this.cloud(p, kept); else if (p.look.image && ["star", "planet", "moon"].includes(p.look.kind)) p.own = this.pictured(p, kept);
      const name = p.own ? null : meshFor(p.look);
      if (name) p.mesh = { name, slot: take(name) };
      if ((p.look.rings && !cloud) || p.look.kind === "blackhole") p.ring = take("ring");
      if (!cloud && p.alpha > 0.01) p.glow = glows++;
    }
    for (const pulse of model.pulses) { const on = this.byId.get(pulse.on); if (on) { const thing: Thing = { id: `pulse:${pulse.id}:${pulse.on}`, entryId: pulse.id, kind: "pulse", label: pulse.label, color: "brass", size: on.thing.size, importance: 8, at: on.thing.at, soft: true }; this.things.push(thing); this.pulseParts.push({ on: pulse.on, slot: glows++, thing }); } }
    for (const r of model.regions) this.region(r, kept);
    for (const [key, o] of this.clouds) if (!kept.has(key)) { this.scene.remove(o); (o as THREE.Mesh).geometry.dispose(); if ((o as THREE.Mesh).material !== this.dustMaterial) ((o as THREE.Mesh).material as THREE.Material).dispose(); this.clouds.delete(key); }
    this.room(need, glows);
    this.buildOrbits(model, objects);
    this.guides(model.guides);

    const reach = Math.max(12, ...model.bodies.map((b) => Math.hypot(...(model.place.at.get(b.id) ?? [0, 0, 0]))), ...model.regions.map((r) => Math.hypot(...r.center) + r.reach));
    this.extent = reach; this.shared.uHaze.value = 0.6 / reach;
    this.lively = model.place.moves.size > 0 || model.movers.length > 0 || model.pulses.length > 0 || model.paths.some((p) => p.look.flow !== 0 || p.look.marker !== "none") || model.bodies.some((b) => b.look.kind === "star" || b.look.kind === "blackhole");
    this.settle(true); this.ask();
  }
  /** Enough instances of every shape. Buffers only grow, so scrubbing time doesn't allocate. */
  private room(need: Map<MeshName, number>, glows: number) {
    for (const [name, mesh] of this.bodies) if (!need.has(name)) mesh.count = 0;
    for (const [name, count] of need) {
      let mesh = this.bodies.get(name);
      if (!mesh || mesh.instanceMatrix.count < count) {
        const old = mesh, size = Math.ceil(count * 1.5) + 8, geometry = old?.geometry ?? meshes[name](); if (old) { this.scene.remove(old); old.dispose(); }
        mesh = new THREE.InstancedMesh(geometry, this.bodyMaterial(name), size); mesh.frustumCulled = false; mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3);
        geometry.setAttribute("aKind", new THREE.InstancedBufferAttribute(new Float32Array(size * 2), 2)); if (name === "ring") mesh.renderOrder = 3;
        this.bodies.set(name, mesh); this.scene.add(mesh);
      }
      mesh.count = count;
    }
    if (!this.glow || this.glow.geometry.getAttribute("position").count < glows) {
      if (this.glow) { this.scene.remove(this.glow); this.glow.geometry.dispose(); }
      const n = Math.ceil(glows * 1.5) + 16; this.glow = this.points(new Float32Array(n * 3), new Float32Array(n), new Float32Array(n * 4), this.dustMaterial); this.glow.frustumCulled = false; this.glow.renderOrder = 4; this.scene.add(this.glow);
    }
    this.glow.geometry.setDrawRange(0, glows);
    const touched = new Set<THREE.BufferAttribute>();
    for (const p of this.parts) {
      const c = this.tinted(p.look.color), seed = dice(p.thing.id)();
      const paint = (name: MeshName, slot: number, color: THREE.Color, second: number) => { const m = this.bodies.get(name)!, kind = m.geometry.getAttribute("aKind") as THREE.InstancedBufferAttribute; m.instanceColor!.setXYZ(slot, color.r, color.g, color.b); kind.setXY(slot, seed, second); touched.add(m.instanceColor!).add(kind); };
      if (p.mesh) paint(p.mesh.name, p.mesh.slot, p.look.kind === "blackhole" ? new THREE.Color(0, 0, 0) : c, p.look.kind === "star" || p.look.kind === "beacon" ? 1 : 0);
      if (p.ring !== undefined) paint("ring", p.ring, c, p.look.kind === "blackhole" ? 1 : 0);
      if (p.glow !== undefined) { (this.glow.geometry.getAttribute("aColor") as THREE.BufferAttribute).setXYZW(p.glow, c.r, c.g, c.b, p.alpha); (this.glow.geometry.getAttribute("aSize") as THREE.BufferAttribute).setX(p.glow, glowOf(p.look).size); }
    }
    const gold = new THREE.Color(this.token("brass-bright"));
    for (const p of this.pulseParts) { (this.glow.geometry.getAttribute("aColor") as THREE.BufferAttribute).setXYZW(p.slot, gold.r, gold.g, gold.b, 0.7); (this.glow.geometry.getAttribute("aSize") as THREE.BufferAttribute).setX(p.slot, p.thing.size * 5 + 1); }
    for (const a of touched) a.needsUpdate = true;
    for (const a of ["aColor", "aSize"]) this.glow.geometry.getAttribute(a).needsUpdate = true;
  }
  private keep(key: string, kept: Set<string>, make: () => THREE.Object3D) { kept.add(key); let o = this.clouds.get(key); if (!o) { o = make(); this.clouds.set(key, o); this.scene.add(o); } return o; }
  private cloud(p: Part, kept: Set<string>) {
    const l = p.look, c = this.tinted(l.color);
    return this.keep(`c:${p.thing.id}:${l.kind}:${l.size}:${c.getHexString()}:${l.density ?? 1}:${l.glow}`, kept, () => {
      const cloud = cloudFor(l, p.thing.id), color = new Float32Array(cloud.size.length * 4), light = 0.4 + l.glow * 0.7;
      cloud.tone.forEach((t, i) => color.set([c.r, c.g, c.b, Math.min(1, t * light)], i * 4));
      const o = this.points(cloud.at, cloud.size, color, this.dustMaterial); o.renderOrder = 2; return o;
    });
  }
  private pictured(p: Part, kept: Set<string>) {
    const id = p.look.image!, c = this.tinted(p.look.color);
    return this.keep(`i:${p.thing.id}:${id}:${c.getHexString()}`, kept, () => {
      let t = this.images.get(id);
      if (!t) { t = new THREE.TextureLoader().load(`/api/files/${id}`, () => this.ask()); t.wrapS = THREE.RepeatWrapping; this.images.set(id, t); }
      return new THREE.Mesh(new THREE.SphereGeometry(0.5, 48, 32), this.material(picture, { uImage: { value: t }, uColor: { value: c } }));
    });
  }
  private region(r: RegionItem, kept: Set<string>) {
    const c = this.tinted(r.look.color), thing: Thing = { id: r.id, entryId: r.entryId, kind: "region", label: r.label, color: r.look.color, size: r.reach, importance: 9, at: r.center, soft: true };
    this.things.push(thing);
    this.keep(`r:${r.id}:${r.draw}:${c.getHexString()}:${r.look.glow}:${JSON.stringify(r.blobs)}`, kept, () => {
      if (r.draw === "hull") {
        const around = new THREE.IcosahedronGeometry(1, 1).getAttribute("position"), at = r.blobs.flatMap((b) => Array.from({ length: around.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(around, i).multiplyScalar(b.r).add(v(b.at))));
        const g = new ConvexGeometry(at), o = new THREE.Mesh(g, this.material(shell, { uColor: { value: c }, uAlpha: { value: 0.5 + r.look.glow * 0.6 } }, { ...additive, side: THREE.DoubleSide })); o.renderOrder = 1; return o;
      }
      const big = Math.min(520, 60 + r.blobs.length * 26), small = big * 2, at = scatter(r.blobs, big + small, r.id), size = new Float32Array(big + small), color = new Float32Array((big + small) * 4), roll = dice(r.id), mean = r.blobs.reduce((n, b) => n + b.r, 0) / r.blobs.length, light = 0.5 + r.look.glow * 0.6;
      for (let i = 0; i < big + small; i++) { const puff = i < big; size[i] = puff ? mean * (0.7 + roll() * 0.9) : 0.03 + roll() ** 3 * 0.12; color.set([c.r, c.g, c.b, (puff ? 0.035 + roll() * 0.05 : 0.4 + roll() * 0.6) * light], i * 4); }
      const o = this.points(at, size, color, this.dustMaterial); o.renderOrder = 1; return o;
    });
  }

  /* Lines */
  private ribbon(key: string, look: PathLook, pieces: { id: string; line: Vec[]; shown: number; tone: number }[], kept: Set<string>) {
    kept.add(key);
    const count = pieces.reduce((n, p) => n + Math.max(0, p.line.length - 1), 0); let r = this.ribbons.get(key);
    if (r && r.mesh.geometry.getAttribute("aStart").count < count) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); r = undefined; }
    if (!r) {
      const g = new THREE.InstancedBufferGeometry(), size = Math.ceil(count * 1.3) + 32, quad = [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0];
      g.setAttribute("position", new THREE.Float32BufferAttribute(quad, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      for (const [n, w] of [["aStart", 3], ["aEnd", 3], ["aFar", 2], ["aPath", 3]] as const) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(size * w), w));
      const m = this.material(ribbon, { uColor: { value: new THREE.Color() }, uDash: { value: new THREE.Vector2() }, uFlow: { value: 0 }, uGlow: { value: 0 }, uWidth: { value: 0 }, uSpread: { value: 4 } }, { ...additive, side: THREE.DoubleSide });
      r = { mesh: new THREE.Mesh(g, m), from: new Map() }; r.mesh.frustumCulled = false; r.mesh.renderOrder = 2; this.scene.add(r.mesh); this.ribbons.set(key, r);
    }
    const u = r.mesh.material.uniforms; (u.uColor.value as THREE.Color).copy(this.tinted(look.color)); (u.uDash.value as THREE.Vector2).set(look.dash || 0.3, look.gap); u.uFlow.value = look.flow; u.uGlow.value = look.glow; u.uWidth.value = look.width / 2;
    r.from.clear(); let at = 0;
    for (const p of pieces) { r.from.set(p.id, at); this.write(r, at, p.line, p.shown, p.tone); at += Math.max(0, p.line.length - 1); }
    r.mesh.geometry.instanceCount = at; this.dropped(r);
  }
  private dropped(r: Ribbon) { for (const n of ["aStart", "aEnd", "aFar", "aPath"]) r.mesh.geometry.getAttribute(n).needsUpdate = true; }
  private write(r: Ribbon, from: number, line: Vec[], shown: number, tone: number) {
    const g = r.mesh.geometry, m = measure(line), get = (n: string) => g.getAttribute(n) as THREE.InstancedBufferAttribute, a = get("aStart"), b = get("aEnd"), f = get("aFar"), p = get("aPath");
    for (let i = 0; i + 1 < line.length; i++) { a.setXYZ(from + i, ...line[i]); b.setXYZ(from + i, ...line[i + 1]); f.setXY(from + i, m.far[i], m.far[i + 1]); p.setXYZ(from + i, m.length + (shown >= 1 ? 1 : 0), shown, tone); }
  }
  private keptRibbons = new Set<string>();
  private buildPaths(model: Model) {
    const kept = (this.keptRibbons = new Set(["draft", "chosen"]));
    for (const [key, items] of Map.groupBy(model.paths, (p) => p.group)) this.ribbon(key, items[0].look, items, kept);
    for (const item of model.paths) {
      const mid = item.line[Math.floor(item.line.length / 2)] ?? [0, 0, 0], thing: Thing = { id: item.id, entryId: item.entryId, kind: "path", label: item.label, color: item.look.color, size: 0.2, importance: 1, at: [...mid] as Vec };
      const row: (typeof this.paths)[number] = { item, line: item.line, color: item.look.color, thing };
      if (item.look.marker !== "none" && item.shown > 0) {
        const spark = item.look.marker === "spark", look: Look = { kind: spark ? "beacon" : "ship", size: spark ? 0.1 : 0.45, color: item.look.color, glow: 1, hull: "courier" };
        // It rides along the path, and picking it picks the path.
        const m: NonNullable<typeof row.marker> = { line: measure(item.line), part: null as unknown as Part }, start = dice(item.id)();
        m.part = { thing: { ...thing, id: `on:${item.id}`, label: "" }, look, alpha: glowOf(look).alpha, where: (s) => along(m.line, ((start + (s * Math.max(0.6, Math.abs(item.look.flow))) / Math.max(1, m.line.length)) % 1) * item.shown) };
        if (item.look.marker === "creature") m.part.mesh = { name: "creature", slot: 0 };
        this.parts.push(m.part); row.marker = m;
      }
      this.paths.push(row); this.things.push(thing);
    }
    for (const [key, r] of this.ribbons) if (!kept.has(key)) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); this.ribbons.delete(key); }
    for (const key of kept) if (!this.ribbons.has(key)) kept.delete(key);
  }
  /** Orbits keep their shape as time moves, and scrubbing through it asks for all of them at every step. */
  private circlesKnown = new WeakMap<Orbit, Vec[]>();
  private circleOf(o: Orbit) { let line = this.circlesKnown.get(o); if (!line) { line = orbitLine(o, 72); this.circlesKnown.set(o, line); } return line; }
  private buildOrbits(model: Model, objects: Map<string, Pick<MapObject, "parentId" | "orbit">>) {
    if (this.orbits) { this.scene.remove(this.orbits); this.orbits.geometry.dispose(); (this.orbits.material as THREE.Material).dispose(); this.orbits = null; }
    this.orbitOf = []; let at = 0;
    for (const b of model.bodies) { const o = objects.get(b.id); if (!o?.orbit || !o.orbit.radius) continue; const line = this.circleOf(o.orbit); this.orbitOf.push({ parentId: o.parentId, at: model.place.at.get(b.id)!, start: at, line }); at += (line.length - 1) * 2; }
    if (!at) return;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(at * 3), 3));
    this.orbits = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.token("control"), transparent: true, opacity: 0.34, depthWrite: false })); this.orbits.frustumCulled = false; this.scene.add(this.orbits);
    this.orbitOf.forEach((o) => this.writeOrbit(o));
  }
  private writeOrbit(o: (typeof this.orbitOf)[number]) {
    const p = this.orbits!.geometry.getAttribute("position") as THREE.BufferAttribute, c = (o.parentId && this.model!.place.at.get(o.parentId)) || [0, 0, 0];
    for (let i = 0; i + 1 < o.line.length; i++) { const a = o.line[i], b = o.line[i + 1]; p.setXYZ(o.start + i * 2, a[0] + c[0], a[1] + c[1], a[2] + c[2]); p.setXYZ(o.start + i * 2 + 1, b[0] + c[0], b[1] + c[1], b[2] + c[2]); }
    p.needsUpdate = true;
  }
  private guides(list: Guide[]) {
    const circle = (center: Vec, r: number, turn: (a: number) => Vec): Vec[] => Array.from({ length: 97 }, (_, i) => { const p = turn((i / 96) * 2 * Math.PI); return [center[0] + p[0] * r, center[1] + p[1] * r, center[2] + p[2] * r]; });
    const level = (a: number): Vec => [Math.cos(a), 0, Math.sin(a)], kept = this.keptRibbons;
    for (const g of list) {
      const lines: Vec[][] = []; let name: Vec = g.at;
      if (g.kind === "direction") { const long = Math.hypot(...g.toward) || 1, end = g.at.map((x, i) => x + (g.toward[i] / long) * g.size) as Vec; lines.push([g.at, end]); name = end; }
      else if (g.kind === "shell") { lines.push(circle(g.at, g.size, level), circle(g.at, g.size, (a) => [Math.cos(a), Math.sin(a), 0]), circle(g.at, g.size, (a) => [0, Math.cos(a), Math.sin(a)])); name = [g.at[0], g.at[1] + g.size, g.at[2]]; }
      else { const r = Math.max(10, Math.hypot(g.toward[0], g.toward[2])); lines.push(circle([g.at[0], g.at[1] + g.size / 2, g.at[2]], r, level), circle([g.at[0], g.at[1] - g.size / 2, g.at[2]], r, level)); name = [g.at[0] + r, g.at[1], g.at[2]]; }
      this.ribbon(`guide:${g.id}`, { color: g.color, width: 0.04, dash: 0.5, gap: 0.7, glow: 0.1, flow: 0, marker: "none" }, lines.map((line, i) => ({ id: String(i), line, shown: 1, tone: 0.55 })), kept);
      this.things.push({ id: `guide:${g.id}`, entryId: "", kind: "pulse", label: g.name, color: g.color, size: 0, importance: 6, at: name, soft: true });
    }
    for (const [key, r] of this.ribbons) if (key.startsWith("guide:") && !kept.has(key)) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); this.ribbons.delete(key); }
  }

  /* Every frame */
  private spot = new THREE.Object3D();
  /** Puts everything where it is at this second. `all` also places what never moves. */
  private settle(all: boolean) {
    const m = this.model; if (!m) return;
    const place = m.place, pull = this.pulled.size ? (id: string) => this.pulled.get(id) ?? null : undefined;
    if (all || place.moves.size) place.place(this.seconds, all ? undefined : place.moves, pull);
    const meshes = new Set<THREE.InstancedMesh>(), glowAt = this.glow.geometry.getAttribute("position") as THREE.BufferAttribute; let glowed = false;
    const set = (name: MeshName, slot: number) => { const mesh = this.bodies.get(name)!; this.spot.updateMatrix(); mesh.setMatrixAt(slot, this.spot.matrix); meshes.add(mesh); };
    for (const p of this.parts) {
      if (p.where) { const now = p.where(this.seconds); p.gone = !now; if (now) { p.thing.at = now.at; p.facing = now.facing; } }
      else if (all || place.moves.has(p.thing.id)) p.thing.at = place.at.get(p.thing.id) ?? p.thing.at;
      else continue;
      const o = this.spot, at = p.thing.at, tilt = dice(p.thing.id)();
      o.position.set(...at); o.scale.setScalar(p.gone ? 0 : p.look.size); o.quaternion.identity();
      if (p.facing) { const f = new THREE.Vector3(...p.facing); if (f.lengthSq() > 0) { f.normalize(); const flat = new THREE.Vector3(f.x, 0, f.z).normalize(); if (flat.lengthSq() > 0) o.quaternion.setFromUnitVectors(ahead, flat).premultiply(new THREE.Quaternion().setFromUnitVectors(flat, f)); else o.quaternion.setFromUnitVectors(ahead, f); } }
      else if (p.mesh && !["sphere", "small"].includes(p.mesh.name)) o.rotation.set(0, tilt * 6.28, 0);
      if (p.mesh) { if (p.look.kind === "blackhole") o.scale.multiplyScalar(0.62); set(p.mesh.name, p.mesh.slot); o.scale.setScalar(p.gone ? 0 : p.look.size); }
      if (p.ring !== undefined) { o.rotation.set((tilt - 0.5) * 0.9 + 0.2, 0, (0.5 - tilt) * 0.7); if (p.look.kind === "blackhole") o.scale.multiplyScalar(1.6); set("ring", p.ring); }
      if (p.glow !== undefined) { glowAt.setXYZ(p.glow, at[0], p.gone ? 1e6 : at[1], at[2]); glowed = true; }
      if (p.own) {
        p.own.position.set(...at); if (p.look.image) p.own.scale.setScalar(p.look.size);
        // A comet's tail points away from what it goes round.
        if (p.look.kind === "comet") { const parent = this.parentOf(p.thing.id), to = new THREE.Vector3(...(parent ?? [0, 0, 0])).sub(p.own.position); if (to.lengthSq() > 0) p.own.quaternion.setFromUnitVectors(ahead, to.normalize()); }
      }
    }
    for (const p of this.pulseParts) { p.thing.at = this.byId.get(p.on)!.thing.at; glowAt.setXYZ(p.slot, ...p.thing.at); (this.glow.geometry.getAttribute("aSize") as THREE.BufferAttribute).setX(p.slot, (p.thing.size * 5 + 1) * (1 + 0.35 * Math.sin(this.seconds * 3))); glowed = true; }
    if (this.pulseParts.length) this.glow.geometry.getAttribute("aSize").needsUpdate = true;
    for (const x of meshes) x.instanceMatrix.needsUpdate = true;
    if (glowed) glowAt.needsUpdate = true;
    for (const p of this.paths) if (p.item.again && (p.item.moving || (all && this.pulled.size))) {
      p.line = p.item.again(); const r = this.ribbons.get(p.item.group)!; this.write(r, r.from.get(p.item.id)!, p.line, p.item.shown, p.item.tone); this.dropped(r); p.thing.at = p.line[Math.floor(p.line.length / 2)]; if (p.marker) p.marker.line = measure(p.line);
    }
    for (const o of this.orbitOf) if (o.parentId && (place.moves.has(o.parentId) || (all && this.pulled.size))) this.writeOrbit(o);
    if (this.drop.visible) this.dropLine();
  }
  private parents = new Map<string, string | null>();
  private parentOf(id: string) { const up = this.parents.get(id); return up ? this.model?.place.at.get(up) : undefined; }
  setParents(parents: Map<string, string | null>) { this.parents = parents; }

  private last = 0;
  /** One frame is ever waiting. The camera speaks up while a frame is being drawn, so without this each frame would ask for two. */
  private next = () => { if (!this.frame && !this.gone) this.frame = requestAnimationFrame(this.tick); };
  private ask = () => { this.dirty = true; this.next(); };
  private tick = (now: number) => {
    this.frame = 0; if (this.gone || this.asleep) return;
    // Left alone, things drift at about sixty frames a second. Only a moving camera asks for more.
    if (!this.dirty && !this.controlsNow.active && now - this.last < 14) { this.next(); return; }
    this.last = now; this.clock.update(now); const step = Math.min(0.1, this.clock.getDelta()), run = this.lively && !this.still, moved = this.controlsNow.update(step);
    if (run) { this.seconds += step; this.shared.uTime.value = this.seconds; this.settle(false); }
    if (run || moved || this.dirty) { this.dirty = false; this.draw(); this.names(); }
    if (moved) this.events.camera();
    this.frames.count++; if (now - this.frames.since > 1000) { this.frames.fps = (this.frames.count * 1000) / (now - this.frames.since); this.frames.count = 0; this.frames.since = now; this.host.dataset.fps = this.frames.fps.toFixed(0); }
    if (run || moved || this.controlsNow.active || this.dirty) this.next();
  };
  private draw() {
    const camera = this.camera, h = this.renderer.domElement.height;
    this.shared.uScale.value = this.isFlat ? (h * this.far.zoom) / (this.far.top - this.far.bottom) : h / (2 * Math.tan((FOV * Math.PI) / 360));
    this.shared.uFocus.value = this.fly.distance;
    const haze = this.shared.uHaze.value; if (this.isFlat) this.shared.uHaze.value = 0;
    this.stars.position.copy(camera.position); this.skyBall.visible = this.stars.visible = !this.isFlat;
    this.renderer.render(this.scene, camera); this.shared.uHaze.value = haze;
  }

  /* Names */
  private project = new THREE.Vector3();
  private onScreen(at: Vec): { x: number; y: number; far: number; scale: number } | null {
    const camera = this.camera, p = this.project.set(...at).applyMatrix4(camera.matrixWorldInverse), far = -p.z;
    if (!this.isFlat && far < 0.05) return null;
    p.applyMatrix4(camera.projectionMatrix); const w = this.host.clientWidth, h = this.host.clientHeight;
    return { x: (p.x * 0.5 + 0.5) * w, y: (0.5 - p.y * 0.5) * h, far, scale: this.isFlat ? this.far.zoom * (h / (this.far.top - this.far.bottom)) : h / (2 * Math.tan((FOV * Math.PI) / 360) * far) };
  }
  private styles = { region: "font-display text-ui font-semibold", place: "font-display text-ui-sm font-semibold", small: "font-ui text-ui-xs", soft: "font-reading text-ui-sm italic" };
  private fonts = new Map<string, string>();
  private wide(text: string, style: string, el: HTMLElement) {
    const key = `${style}|${text}`; let n = this.widths.get(key);
    if (n === undefined) { let font = this.fonts.get(style); if (!font) { el.className = `${this.base} ${style}`; const c = getComputedStyle(el); font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; this.fonts.set(style, font); } this.pen.font = font; n = this.pen.measureText(text).width; this.widths.set(key, n); }
    return n;
  }
  private base = "pointer-events-none absolute left-0 top-0 whitespace-nowrap text-shadow-lift will-change-transform";
  private names() {
    const w = this.host.clientWidth, h = this.host.clientHeight, found: { t: Thing; x: number; y: number; r: number; per: number; score: number; fade: number }[] = [], gone = new Set(this.parts.filter((p) => p.gone).map((p) => p.thing.id));
    // How far the eye can read depends on how large the whole is, so small and huge universes both work.
    const wideness = Math.max(0.6, this.extent / 26);
    for (const t of this.things) {
      if (!t.label || gone.has(t.id)) continue;
      const main = t.id === this.selected || t.id === this.hovered; if (t.kind === "path" && !main) continue;
      const p = this.onScreen(t.at); if (!p || p.x < -40 || p.x > w + 40 || p.y < -20 || p.y > h + 20) continue;
      const reach = labelReach(t.importance) * wideness, far = this.isFlat ? h / p.scale : p.far; if (!main && far > reach) continue;
      // Standing inside a region, its name would only be in the way.
      if (t.kind === "region" && !main && !this.isFlat && p.far < t.size * 0.6) continue;
      found.push({ t, x: p.x, y: p.y, r: Math.min(80, (t.size / 2) * p.scale), per: p.scale, score: main ? 1e6 : t.importance * 10 - (far / reach) * 12, fade: main ? 1 : Math.min(1, 0.35 + (1 - far / reach) * 4) });
    }
    found.sort((a, b) => b.score - a.score); this.boxes = []; this.drawn = []; let used = 0;
    for (const f of found.slice(0, 260)) {
      if (used >= POOL) break;
      const el = (this.pool[used] ??= this.layer.appendChild(document.createElement("span"))), style = f.t.kind === "region" ? this.styles.region : f.t.soft ? this.styles.soft : f.t.importance >= 4 ? this.styles.place : this.styles.small;
      const text = f.t.flagged ? `${f.t.label} ⚑` : f.t.label, wide = this.wide(text, style, el), high = 22, y = f.t.kind === "region" ? f.y - Math.min(140, f.t.size * f.per * 0.6) - high / 2 : f.t.kind === "path" ? f.y - high - 8 : f.y + f.r + 5, x = f.x - wide / 2, box = { hit: f.t, x: x - 4, y: y - 1, w: wide + 8, h: high };
      if (f.score < 1e6 && this.boxes.some((b) => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)) continue;
      const color = f.t.id === this.selected ? this.token("brass-bright") : f.t.kind === "region" || f.t.soft ? `#${new THREE.Color(this.color(f.t.color)).lerp(new THREE.Color(this.token("text")), 0.35).getHexString()}` : this.token("text"), name = `${this.base} ${style}`;
      if (el.className !== name) el.className = name; if (el.textContent !== text) el.textContent = text;
      el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; el.style.color = color; el.style.opacity = f.fade.toFixed(2); el.hidden = false;
      this.boxes.push(box); this.drawn.push({ text, x, y, font: this.fonts.get(style)!, color }); used++;
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i].hidden = true;
    for (const { el, handle } of this.handles) { const p = this.onScreen(handle.kind === "height" ? [handle.at[0], handle.at[1], handle.at[2]] : handle.at); el.hidden = !p; if (p) el.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - (handle.kind === "height" ? 44 : 0)).toFixed(1)}px) translate(-50%,-50%)`; }
  }

  /* Pointing */
  /** What is under a spot on the screen: names first, then the nearest object, then paths. */
  hit(x: number, y: number, slack = 10): Hit | null {
    let best: Hit | null = null, least = Infinity;
    for (const p of this.parts) { if (p.gone || p.thing.id.startsWith("on:")) continue; const s = this.onScreen(p.thing.at); if (!s) continue; const big = cloudKinds.includes(p.look.kind) ? 0.3 : 0.5, r = Math.max(4, p.look.size * big * s.scale) + slack, d = Math.hypot(s.x - x, s.y - y); if (d < r) { const score = (d / r) * (this.isFlat ? 1 : s.far); if (score < least) { least = score; best = p.thing; } } }
    if (best) return this.asHit(best);
    const name = this.boxes.find((b) => b.hit.entryId && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (name) return this.asHit(name.hit);
    least = slack;
    for (const p of this.paths) { if (p.item.shown <= 0) continue; let a: { x: number; y: number } | null = null; for (const q of p.line) { const s = this.onScreen(q); if (a && s) { const dx = s.x - a.x, dy = s.y - a.y, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a.x + dx * t - x, a.y + dy * t - y); if (d < least) { least = d; best = p.thing; } } a = s; } }
    return best && this.asHit(best);
  }
  private asHit = (t: Hit): Hit => ({ id: t.id, entryId: t.entryId, kind: t.kind });
  /** Where a spot on the screen lands: on the working plane, or as deep as whatever is in view. */
  ground(x: number, y: number, through?: Vec): Vec | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((x / this.host.clientWidth) * 2 - 1, 1 - (y / this.host.clientHeight) * 2), this.camera);
    const to = new THREE.Vector3(), target = this.controlsNow.getTarget(new THREE.Vector3()), level = new THREE.Plane(up, -(through ? through[1] : this.plane.height)), facing = this.camera.getWorldDirection(new THREE.Vector3());
    const plane = this.plane.on && (this.isFlat || Math.abs(ray.ray.direction.y) > 0.03) ? level : new THREE.Plane().setFromNormalAndCoplanarPoint(facing, through ? v(through) : target);
    if (!ray.ray.intersectPlane(plane, to) || to.distanceTo(target) > 8000) return null;
    return vec(to).map((n) => Math.round(n * 100) / 100) as Vec;
  }
  private pointer(canvas: HTMLCanvasElement) {
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void) => { el.addEventListener(type, fn); this.off.push(() => el.removeEventListener(type, fn)); };
    const local = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    let down: { x: number; y: number; id: number; hit: Hit | null; from: Vec; base: Vec; dragging: boolean } | null = null, last = 0, many = 0;
    on(canvas, "pointerdown", (e) => {
      many++; if (many > 1 || e.button !== 0) { down = null; return; }
      const p = local(e), hit = this.hit(p.x, p.y, e.pointerType === "touch" ? 20 : 10); down = { ...p, id: e.pointerId, hit, from: [0, 0, 0], base: [0, 0, 0], dragging: false };
      const part = hit?.kind === "body" ? this.byId.get(hit.id) : undefined;
      if (this.canDrag && part && hit!.id === this.selected && !this.orbiting(hit!.id)) { this.controlsNow.enabled = false; down.dragging = true; down.from = this.ground(p.x, p.y, part.thing.at) ?? part.thing.at; down.base = part.thing.at; canvas.setPointerCapture(e.pointerId); }
    });
    on(canvas, "pointermove", (e) => {
      const p = local(e);
      if (down?.dragging && down.hit) {
        if (Math.hypot(p.x - down.x, p.y - down.y) < 4 && !this.pulled.has(down.hit.id)) return;
        const to = this.ground(p.x, p.y, down.base); if (!to) return;
        const at = down.base.map((n, i) => n + to[i] - down!.from[i]) as Vec; this.pull(down.hit.id, at); return;
      }
      if (e.buttons || e.pointerType === "touch") return;
      const hit = this.hit(p.x, p.y); canvas.style.cursor = hit ? "pointer" : "";
      if (hit?.id !== this.hovered) { this.hovered = hit?.id ?? null; this.mark(); this.ask(); this.events.hover(hit, p.x, p.y); }
    });
    const lift = (e: PointerEvent) => {
      many = Math.max(0, many - 1); const was = down; down = null; if (!was || was.id !== e.pointerId) return;
      if (was.dragging) { this.controlsNow.enabled = true; const at = was.hit && this.pulled.get(was.hit.id); if (at && was.hit) { this.events.drag(was.hit.id, at, true); return; } }
      const p = local(e); if (e.type === "pointercancel" || Math.hypot(p.x - was.x, p.y - was.y) > 5) return;
      const twice = e.timeStamp - last < 320; last = e.timeStamp;
      if (twice && was.hit) this.events.double(was.hit); else this.events.click(was.hit, this.ground(p.x, p.y), e.shiftKey);
    };
    on(canvas, "pointerup", lift); on(canvas, "pointercancel", lift);
    on(canvas, "pointerleave", () => { if (this.hovered) { this.hovered = null; this.mark(); this.ask(); this.events.hover(null, 0, 0); } });
  }
  private orbiting = (id: string) => this.orbitOf.some((o) => o.at === this.model?.place.at.get(id)) || this.orbitIds.has(id);
  private orbitIds = new Set<string>();
  setOrbiting(ids: Set<string>) { this.orbitIds = ids; }
  /** Moves an object while it's being held, along with everything that hangs on it. */
  private pull(id: string, world: Vec) {
    const parent = this.parentOf(id), at = (parent ? world.map((n, i) => n - parent[i]) : world).map((n) => Math.round(n * 100) / 100) as Vec;
    this.pulled.set(id, at); this.settle(true); this.events.drag(id, at, false); this.ask();
  }

  /* Choosing and building */
  select(id: string | null) { this.selected = id; this.mark(); this.dropLine(); this.ask(); }
  /** The chosen path is drawn once more, brighter. */
  private mark() {
    const rows = [this.selected, this.hovered].flatMap((id) => this.paths.find((p) => p.item.id === id) ?? []), old = this.ribbons.get("chosen");
    if (!rows.length) { if (old) old.mesh.visible = false; return; }
    this.ribbon("chosen", { ...rows[0].item.look, color: "text", width: rows[0].item.look.width * 1.6, dash: 0, gap: 0, flow: 0, glow: 1 }, rows.map((r) => ({ id: r.item.id, line: r.line, shown: r.item.shown, tone: 0.55 })), new Set()); this.ribbons.get("chosen")!.mesh.visible = true;
  }
  draft(d: Draft) {
    const old = this.ribbons.get("draft");
    if (!d || d.line.length < 2) { if (old) old.mesh.visible = false; } else { this.ribbon("draft", d.look, [{ id: "draft", line: d.line, shown: 1, tone: 1 }], new Set()); this.ribbons.get("draft")!.mesh.visible = true; }
    this.ask();
  }
  /** The level things are placed on. Without it, they land as deep as what is in view. */
  work(o: { building: boolean; height: number; snap: boolean }) {
    this.canDrag = o.building; this.plane = { height: o.height, on: o.snap, grid: o.building && o.snap }; this.grid.visible = this.plane.grid; this.grid.position.y = o.height;
    if (this.plane.grid) {
      const step = 10 ** Math.max(0, Math.round(Math.log10(this.extent / 12))), n = 24, r = step * n, at: number[] = []; for (let i = -n; i <= n; i++) at.push(-r, 0, i * step, r, 0, i * step, i * step, 0, -r, i * step, 0, r);
      this.grid.geometry.dispose(); this.grid.geometry = new THREE.BufferGeometry(); this.grid.geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    }
    this.dropLine(); this.ask();
  }
  private dropLine() {
    const at = this.selected ? this.byId.get(this.selected)?.thing.at : undefined; this.drop.visible = Boolean(this.canDrag && at && Math.abs(at[1] - this.plane.height) > 0.01);
    if (this.drop.visible && at) { const p = this.drop.geometry.getAttribute("position") as THREE.BufferAttribute; p.setXYZ(0, ...at); p.setXYZ(1, at[0], this.plane.height, at[2]); p.needsUpdate = true; }
  }
  setHandles(list: Handle[]) {
    const old = new Map(this.handles.map((h) => [h.handle.id, h])); this.handles = list.map((handle) => { const known = old.get(handle.id); old.delete(handle.id); if (known) { known.handle = handle; known.el.title = handle.label; return known; } return { handle, el: this.grip(handle) }; });
    for (const { el } of old.values()) el.remove(); this.ask();
  }
  private grip(first: Handle) {
    const el = document.createElement("span"); el.title = first.label; el.dataset.handle = first.id;
    el.className = first.kind === "height" ? "pointer-events-auto absolute left-0 top-0 h-6 w-3 cursor-ns-resize touch-none rounded-full border border-brass bg-overlay" : "pointer-events-auto absolute left-0 top-0 size-3 cursor-grab touch-none rounded-full border border-brass bg-canvas";
    const row = () => this.handles.find((h) => h.el === el)!; let from: { y: number; at: Vec } | null = null;
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); from = { y: e.clientY, at: row().handle.at }; });
    const to = (e: PointerEvent): Vec | null => { const { handle } = row(); if (handle.kind === "height") { const s = this.onScreen(from!.at); return s && [from!.at[0], Math.round((from!.at[1] - (e.clientY - from!.y) / s.scale) * 100) / 100, from!.at[2]]; } const r = this.host.getBoundingClientRect(); return this.ground(e.clientX - r.left, e.clientY - r.top, from!.at); };
    el.addEventListener("pointermove", (e) => { if (!from) return; const at = to(e); if (!at) return; const h = row(); h.handle = { ...h.handle, at }; this.events.handle(h.handle.id, at, false); this.ask(); });
    const end = () => { if (!from) return; const moved = row().handle.at !== from.at; from = null; if (moved) this.events.handle(row().handle.id, row().handle.at, true); }; el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    return this.layer.appendChild(el);
  }
  /** Shows a height while its handle is held. */
  hold(id: string, world: Vec) { this.pull(id, world); }

  /* The camera */
  private controls(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, el: HTMLElement) { const c = new CameraControls(camera, el); c.smoothTime = 0.22; c.draggingSmoothTime = 0.06; for (const e of ["controlstart", "control", "wake", "transitionstart", "update"] as const) c.addEventListener(e, () => { if (!this.frame) this.ask(); }); return c; }
  private get controlsNow() { return this.isFlat ? this.chart : this.fly; }
  private get camera() { return this.isFlat ? this.far : this.near; }
  get flat() { return this.isFlat; }
  getCamera(): Camera { return { from: vec(this.fly.getPosition(new THREE.Vector3())), to: vec(this.fly.getTarget(new THREE.Vector3())) }; }
  setCamera(c: Camera, smooth = true) { void this.fly.setLookAt(...c.from, ...c.to, smooth && !this.still); void this.chart.moveTo(...c.to, smooth && !this.still); this.ask(); }
  setFlat(flat: boolean) {
    if (flat === this.isFlat) return;
    const target = this.controlsNow.getTarget(new THREE.Vector3());
    if (flat) { const wide = this.fly.getPosition(new THREE.Vector3()).distanceTo(this.fly.getTarget(new THREE.Vector3())) * 2 * Math.tan((FOV * Math.PI) / 360); void this.chart.moveTo(target.x, 0, target.z, false); void this.chart.zoomTo((this.far.top - this.far.bottom) / Math.max(1, wide), false); }
    else void this.fly.moveTo(target.x, this.fly.getTarget(new THREE.Vector3()).y, target.z, false);
    this.isFlat = flat; this.fly.enabled = !flat; this.chart.enabled = flat; this.rings.visible = flat; if (flat) this.circles(); this.controlsNow.update(0); this.ask();
  }
  /** Measuring circles for the flat chart. */
  private circles() {
    const step = 10 ** Math.floor(Math.log10(Math.max(10, this.extent))), at: number[] = [], n = Math.ceil((this.extent * 1.4) / step) * 2;
    for (let k = 1; k <= Math.min(40, n); k++) for (let i = 0; i < 128; i++) for (const a of [i, i + 1]) at.push((Math.cos((a / 128) * 6.28319) * k * step) / 2, -500, (Math.sin((a / 128) * 6.28319) * k * step) / 2);
    this.rings.geometry.dispose(); this.rings.geometry = new THREE.BufferGeometry(); this.rings.geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  }
  /** Flies to something, keeping the angle you were looking from. */
  flyTo(id: string) {
    const t = this.things.find((x) => x.id === id); if (!t) return false;
    const path = this.paths.find((p) => p.item.id === id), room = path ? measure(path.line).length * 0.9 + 3 : t.kind === "region" ? t.size * 2.6 : cloudKinds.includes((this.byId.get(id)?.look.kind ?? "star")) ? t.size * 3 + 2 : t.size * 5 + 3.5;
    if (this.isFlat) { void this.chart.moveTo(t.at[0], 0, t.at[2], !this.still); void this.chart.zoomTo((this.far.top - this.far.bottom) / Math.max(6, room * 1.6), !this.still); }
    else { const way = this.fly.getPosition(new THREE.Vector3()).sub(this.fly.getTarget(new THREE.Vector3())); if (way.lengthSq() < 1e-6) way.set(0.3, 0.5, 1); way.normalize().multiplyScalar(room); void this.fly.setLookAt(t.at[0] + way.x, t.at[1] + way.y, t.at[2] + way.z, ...t.at, !this.still); }
    this.ask(); return true;
  }
  /** Steps back until everything is in view. */
  fit(smooth = true) {
    const at = [...this.things.filter((t) => t.entryId && t.kind !== "pulse").flatMap((t) => [v(t.at)]), ...this.paths.flatMap((p) => [v(p.line[0]), v(p.line.at(-1)!)])], box = new THREE.Box3().setFromPoints(at.length ? at : [new THREE.Vector3()]), ball = box.getBoundingSphere(new THREE.Sphere());
    for (const t of this.things) if (t.kind === "region") ball.radius = Math.max(ball.radius, ball.center.distanceTo(v(t.at)) + t.size); const r = Math.max(6, ball.radius) * 1.15, c = ball.center, go = smooth && !this.still, narrow = Math.min(1, this.host.clientWidth / Math.max(1, this.host.clientHeight));
    const far = r / Math.sin((FOV * Math.PI) / 360) / narrow; void this.fly.setLookAt(c.x + far * 0.28, c.y + far * 0.42, c.z + far * 0.86, c.x, c.y, c.z, go);
    void this.chart.moveTo(c.x, 0, c.z, go); void this.chart.zoomTo(((this.far.top - this.far.bottom) / (r * 2.2)) * narrow, go); this.ask();
  }
  zoom(by: number) { if (this.isFlat) void this.chart.zoomTo(this.far.zoom * by, !this.still); else void this.fly.dollyTo(this.fly.distance / by, !this.still); this.ask(); }
  turn(x: number, y: number) { if (this.isFlat) { const s = (this.far.top - this.far.bottom) / this.far.zoom; void this.chart.truck(x * s * 0.1, y * s * 0.1, !this.still); } else void this.fly.rotate(x * 0.16, y * 0.12, !this.still); this.ask(); }
  slide(x: number, y: number) { const s = this.isFlat ? (this.far.top - this.far.bottom) / this.far.zoom : this.fly.distance; void this.controlsNow.truck(x * s * 0.1, y * s * 0.1, !this.still); this.ask(); }
  /** For a small picture on a page: dragging turns it, and scrolling past it still scrolls the page. */
  quiet() { const A = CameraControls.ACTION; this.fly.mouseButtons.wheel = this.fly.mouseButtons.right = this.fly.mouseButtons.middle = A.NONE; Object.assign(this.fly.touches, { two: A.NONE, three: A.NONE }); this.renderer.domElement.className = "block size-full touch-pan-y"; }
  setStill(still: boolean) { this.still = still; this.ask(); }
  /** Where something is on the screen now, so a card can sit beside it. */
  screenOf(id: string) { const t = this.things.find((x) => x.id === id); return t ? this.onScreen(t.at) : null; }
  positionOf(id: string): Vec | null { return this.model?.place.at.get(id) ?? this.things.find((t) => t.id === id)?.at ?? null; }

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight); this.renderer.setSize(w, h, false);
    this.near.aspect = w / h; this.near.updateProjectionMatrix(); this.far.top = 50; this.far.bottom = -50; this.far.left = (-50 * w) / h; this.far.right = (50 * w) / h; this.far.updateProjectionMatrix();
    this.shared.uScreen.value.set(this.renderer.domElement.width / 2, this.renderer.domElement.height / 2); this.dirty = true; this.controlsNow.update(0); if (this.model) { this.draw(); this.names(); } this.ask();
  }
  /** What's on the screen as an image, names and all. */
  async picture(): Promise<Blob> {
    const ratio = this.renderer.getPixelRatio(), w = this.host.clientWidth, h = this.host.clientHeight, big = Math.min(4, Math.max(2, 3840 / w)), out = document.createElement("canvas"), g = out.getContext("2d")!;
    out.width = Math.round(w * big); out.height = Math.round(h * big);
    this.renderer.setPixelRatio(big); this.renderer.setSize(w, h, false); this.shared.uScreen.value.set(out.width / 2, out.height / 2); this.draw(); this.names(); g.drawImage(this.renderer.domElement, 0, 0, out.width, out.height);
    this.renderer.setPixelRatio(ratio); this.resize();
    g.scale(big, big); g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 3; g.strokeStyle = this.token("canvas");
    for (const l of this.drawn) { g.font = l.font; g.fillStyle = l.color; g.strokeText(l.text, l.x, l.y + 10); g.fillText(l.text, l.x, l.y + 10); }
    return new Promise((yes, no) => out.toBlob((b) => (b ? yes(b) : no(new Error("The picture couldn’t be made."))), "image/png"));
  }
  dispose() {
    this.gone = true; cancelAnimationFrame(this.frame); this.frame = 0; this.off.forEach((f) => f()); this.fly.dispose(); this.chart.dispose(); this.clock.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) (x as THREE.Material | undefined)?.dispose(); }); this.images.forEach((t) => t.dispose());
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove(); this.layer.remove();
  }
}

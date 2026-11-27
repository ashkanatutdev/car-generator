/*
 * Kit: the single geometry source of the generator.
 *
 * A car builder creates flat parts, places each one in the world with a frame
 * (see vec.js) and declares tabs. Every tab records a joint; at build time the matching
 * slot is computed from the real 3D position of the tab and the target part, so slots
 * follow the material thickness and any angle automatically.
 *
 * Output (IR) per part, all in mm:
 *   shapes  nominal outline + holes in local 2D (Y up)  -> 3D preview
 *   cut     shapes grown by kerf / 2 (holes shrink)      -> 2D sheets and exported SVG
 *   engrave polylines in local 2D, on the visible (+n) face
 *   frame   placement in the world, extrusion 0..t along frame.n
 */
import { add, sub, mul, dot, cross, toWorld, toLocal } from './vec';
import { solid, offsetShapes, hull, bbox, shapesArea, clipLines } from './poly';
import type { Bend, Frame, PartIR, Poly, Pt, Vec3 } from '../types';

export interface PartOpts { code: string; name?: string; step?: number; frame: Frame; outline?: Poly; tags?: Record<string, unknown> }
interface Joint { owner: Part; target: Part; rect: Poly; slot?: Poly }

export class Part {
  kit: Kit;
  code: string;
  name: string;
  step: number;
  frame: Frame;
  adds: Poly[];
  subs: Poly[];
  engr: Poly[];
  /** open cut lines (flex cuts) */
  slits: Poly[];
  bend?: Bend;
  tags: Record<string, unknown>;
  constructor(kit: Kit, o: PartOpts) {
    this.kit = kit;
    this.code = o.code;
    this.name = o.name || '';
    this.step = o.step || 0;
    this.frame = o.frame;
    this.adds = o.outline ? [o.outline] : [];
    this.subs = [];
    this.engr = [];
    this.slits = [];
    this.tags = o.tags || {};
  }
  add(p: Poly) { this.adds.push(p); return this; }
  sub(p: Poly) { this.subs.push(p); return this; }
  engrave(line: Poly, closed = false) {
    if (line.length > 1) this.engr.push(closed ? [...line, line[0]] : line);
    return this;
  }
  world(x: number, y: number, z = 0) { return toWorld(this.frame, x, y, z); }
}

export class Kit {
  t: number;
  noJoints: boolean;
  kerf: number;
  parts: Part[];
  joints: Joint[];
  laps: [Part, Part][];
  warnings: string[];
  constructor({ t, kerf = 0, joints = true }: { t: number; kerf?: number; joints?: boolean }) {
    this.t = t;
    this.noJoints = !joints; // design only: lets the check compare cuts without tabs and slots
    this.kerf = kerf;
    this.parts = [];
    this.joints = [];
    this.laps = []; // cross-lapped pairs, for the assembly manual
    this.warnings = [];
  }

  part(o: PartOpts) {
    const p = new Part(this, o);
    this.parts.push(p);
    return p;
  }

  // A slot cut by hand (not through tabs()), e.g. a cross-shaped hole for a cross-lapped pair
  jointHole(part: Part, poly: Poly) {
    if (!this.noJoints) part.sub(poly);
  }

  /*
   * A joint whose slot the caller works out itself (a tab of a bent panel): `slot` is the hole in
   * the target's local coordinates. The owner's tab is drawn by the caller too.
   */
  slot(owner: Part, target: Part, slot: Poly) {
    if (this.noJoints) return;
    this.joints.push({ owner, target, rect: [], slot });
  }

  // Signed depth of a world point inside the slab of `target` (0 = near face, t = far face)
  depthIn(target: Part, p: Vec3) { return dot(target.frame.n, sub(p, target.frame.o)); }

  /*
   * Tabs on the edge a -> b of `owner` (local 2D points), centred at fractions `fracs`
   * of the edge, each `width` wide. They grow towards `target` and pass exactly through it.
   */
  tabs(owner: Part, a: Pt, b: Pt, fracs: number[], width: number, target: Part, opt: { extra?: number } = {}) {
    if (this.noJoints) return;
    const t = this.t, F = owner.frame;
    const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey);
    const e: Pt = [ex / L, ey / L];
    let d: Pt = [-e[1], e[0]];
    const D = (dd: Pt) => add(mul(F.u, dd[0]), mul(F.v, dd[1]));
    const mid = owner.world((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, t / 2);
    const s0 = this.depthIn(target, mid);
    const far = s0 < t / 2 ? t : 0;
    let k = dot(target.frame.n, D(d));
    if ((far - s0) * k < 0) { d = [-d[0], -d[1]]; k = -k; }
    if (Math.abs(k) < 0.05) { this.warnings.push(`tab ${owner.code}->${target.code} parallel`); return; }
    const nn = dot(target.frame.n, F.n);
    let depth = Infinity;
    for (const z of [0, t]) depth = Math.min(depth, (far - (s0 + nn * (z - t / 2))) / k);
    depth = Math.max(0.5, depth + (opt.extra || 0));
    for (const f of fracs) {
      const c: Pt = [a[0] + ex * f, a[1] + ey * f];
      const h = width / 2;
      const r: Poly = [
        [c[0] - e[0] * h, c[1] - e[1] * h],
        [c[0] + e[0] * h, c[1] + e[1] * h],
        [c[0] + e[0] * h + d[0] * depth, c[1] + e[1] * h + d[1] * depth],
        [c[0] - e[0] * h + d[0] * depth, c[1] - e[1] * h + d[1] * depth],
      ];
      // a hair of overlap back into the owner so the union is one piece
      const back: Poly = [[r[0][0] - d[0] * 0.05, r[0][1] - d[1] * 0.05], [r[1][0] - d[0] * 0.05, r[1][1] - d[1] * 0.05], r[2], r[3]];
      owner.add(back);
      this.joints.push({ owner, target, rect: r });
    }
  }

  // Hole in `target` where a prism (local rect of `owner`, through its thickness) passes
  slotFootprint(owner: Part, rect: Poly, target: Part) {
    const t = this.t, pts: number[][] = [];
    const corners: Vec3[] = [];
    for (const z of [0, t]) for (const [x, y] of rect) corners.push(toLocal(target.frame, owner.world(x, y, z)));
    const n = rect.length;
    const edges: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      edges.push([i, (i + 1) % n], [n + i, n + ((i + 1) % n)], [i, n + i]);
    }
    for (const c of corners) if (c[2] >= -1e-6 && c[2] <= t + 1e-6) pts.push(c);
    for (const [i, j] of edges) {
      const A = corners[i], B = corners[j];
      for (const s of [0, t]) {
        if ((A[2] - s) * (B[2] - s) < 0) {
          const q = (s - A[2]) / (B[2] - A[2]);
          pts.push([A[0] + (B[0] - A[0]) * q, A[1] + (B[1] - A[1]) * q]);
        }
      }
    }
    return pts.length >= 3 ? hull(pts) : null;
  }

  /*
   * Cross-lap of two parts whose planes share the vertical direction (local y = world z).
   * `top` gets its slot from above, `bottom` from below; they meet at world height zMid.
   */
  crossLap(top: Part, bottom: Part, zMid: number) {
    if (this.noJoints) return;
    this.laps.push([top, bottom]);
    const cut = (P: Part, Q: Part, fromTop: boolean) => {
      // strip of P covered by Q's slab, measured along P's local x at P's mid plane
      const xs: number[] = [];
      const base = toWorld(P.frame, 0, 0, this.t / 2);
      const k = dot(Q.frame.n, P.frame.u);
      if (Math.abs(k) < 0.05) { this.warnings.push(`crosslap ${P.code}/${Q.code} parallel`); return; }
      for (const s of [0, this.t]) xs.push((s - this.depthIn(Q, base)) / k);
      const yMid = zMid - P.frame.o[2];
      const big = 1e4;
      const x0 = Math.min(...xs), x1 = Math.max(...xs);
      P.sub(fromTop ? [[x0, yMid], [x1, yMid], [x1, big], [x0, big]] : [[x0, -big], [x1, -big], [x1, yMid], [x0, yMid]]);
    };
    cut(top, bottom, true);
    cut(bottom, top, false);
  }

  build({ minArea = 0.5 } = {}) {
    const slots = new Map<Part, Poly[]>();
    for (const j of this.joints) {
      const fp = j.slot || this.slotFootprint(j.owner, j.rect, j.target);
      if (!fp) { this.warnings.push(`slot ${j.owner.code}->${j.target.code} missed`); continue; }
      if (!slots.has(j.target)) slots.set(j.target, []);
      slots.get(j.target)!.push(fp);
    }
    // who holds whom, for the assembly manual: codes this part tabs into or laps with, and whether
    // anything at all joins it (a part with no joint is glued on its engraved outline)
    const joins = new Map(this.parts.map((p) => [p, new Set<string>()])), into = new Map(this.parts.map((p) => [p, new Set<string>()]));
    const held = new Set<Part>();
    for (const j of this.joints) { joins.get(j.owner)!.add(j.target.code); into.get(j.target)!.add(j.owner.code); held.add(j.owner); held.add(j.target); }
    for (const [a, b] of this.laps) { joins.get(a)!.add(b.code); joins.get(b)!.add(a.code); held.add(a); held.add(b); }
    const out: PartIR[] = [];
    let id = 0;
    for (const p of this.parts) {
      let shapes = solid(p.adds, [...p.subs, ...(slots.get(p) || [])]);
      shapes = shapes.filter((s) => shapesArea([s]) > minArea);
      if (!shapes.length) { this.warnings.push(`part ${p.code} empty`); continue; }
      if (shapes.length > 1) {
        // keep the largest piece; small crumbs come from boolean noise
        shapes.sort((a, b) => shapesArea([b]) - shapesArea([a]));
        if (shapesArea([shapes[1]]) > 2) this.warnings.push(`part ${p.code} splits in ${shapes.length}`);
        shapes = [shapes[0]];
      }
      const cutShapes = offsetShapes(shapes, this.kerf / 2);
      out.push({
        id: id++,
        code: p.code,
        name: p.name,
        step: p.step,
        tags: p.tags,
        joins: [...joins.get(p)!],
        heldBy: [...into.get(p)!],
        glued: !held.has(p),
        frame: p.frame,
        t: this.t,
        shapes,
        cut: cutShapes,
        engrave: clipLines(p.engr, shapes),
        slits: p.slits.length ? clipLines(p.slits, shapes) : undefined,
        bend: p.bend,
        box: bbox(shapes.map((s) => s.outer)),
        area: shapesArea(shapes),
        spin: p.tags.spin as PartIR['spin'],
        fit: p.tags.fit as PartIR['fit'],
      });
    }
    return { parts: out, warnings: this.warnings };
  }
}

// Evenly spaced tab centres along an edge, leaving `margin` (fraction) at each end
export function spread(n: number, margin = 0.2) {
  if (n <= 1) return [0.5];
  return Array.from({ length: n }, (_, i) => margin + ((1 - 2 * margin) * i) / (n - 1));
}

// A sensible tab width and count for an edge of length L at thickness t
export function tabPlan(L: number, t: number, { maxCount = 4, minGap = 2 } = {}) {
  const w = Math.max(1.6 * t, Math.min(4 * t, L * 0.18));
  let n = Math.max(1, Math.min(maxCount, Math.floor((L * 0.8) / (w + minGap * t))));
  return { w: Math.min(w, L * 0.6), n };
}

export { cross };

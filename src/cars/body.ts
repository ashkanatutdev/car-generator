/*
 * Body: what every car is built from.
 *
 * Profile coordinates: s runs from the front bumper (s = 0) to the back (s = L), z up from the
 * table. The world is mm with Z up: x = L / 2 - s (the car faces +x), y across the car, the left
 * side at +y. Everything a car draws on its sides is drawn once in profile coordinates.
 *
 * Construction (3 mm plates, every edge that meets another part is a tab through a slot):
 *   - two side panels (B1 left, B2 right) carry the car's silhouette, the wheel arches and the
 *     windows; every other part tabs into them.
 *   - the skin: flat plates (K1, K2 ...) along the car's outline from the front valance, over the
 *     bonnet, windscreen and roof, down to the tail. They sit between the sides, their outer face
 *     LIP mm inside the silhouette, so every slot has wood around it. Where two plates meet at an
 *     outside corner, the steeper one stops short so they never overlap.
 *   - the floor (F1) runs between the sides above the axles. Under it hang the axle frames: two
 *     bearers (A) with round bearing holes and a bridge (R) between them, all tabbed into the floor.
 *   - square axles (X, t x t) turn in the bearing holes; each wheel is two discs (back and face)
 *     pressed onto the axle by their square holes, so the wheels and the axle turn together.
 *   - inside: a dashboard, seat backs and seats, tabbed into the floor and the sides.
 * Assembly: floor, axle frames, interior, the low front and back plates, left side, the rest of
 * the skin, right side, axles, wheels, bumpers and details.
 */
import { Kit, type Part } from '../geom/kit';
import { frame } from '../geom/vec';
import { rect, circle, solid, offsetShapes, unionShapes, diffShapes, intersectShapes, shapesArea, bbox, insideShapes } from '../geom/poly';
import type { Poly, Pt, Shape, Vec3 } from '../types';
import { wheelArt, type WheelStyle } from './wheels';

/** side material left around every plate and slot (mm) */
export const LIP = 1.8;
/** gap between a side panel and the axle bearer inside it (wood between the bearer slots and the floor edge) */
const BEARER_GAP = 1.6;
/** running clearance between a turning wheel and what it turns against */
const RUN = 0.3;
/** radius of a bearing hole: a t x t square axle turns freely in it */
export const bearingR = (t: number) => (t * Math.SQRT2) / 2 + 0.3;
/** side of the square hole that grips the axle (press fit) */
export const gripHole = (t: number) => t - 0.08;
/** free space round a bearing hole, a slot or an opening (mm) */
const MARGIN = 1.0;

export type Paint = 'body' | 'roof' | 'trim' | 'glass' | 'tyre' | 'inside' | 'chassis' | 'accent';

export interface SkinSeg {
  /** end point of this stretch of the outline (profile coordinates) */
  to: Pt;
  /** no plate here: an open cockpit, a pickup bed */
  open?: boolean;
  code?: string;
  name?: string;
  paint?: Paint;
  /** the plate is a frame around a window: openings in plate coordinates (see Plate) */
  glass?: (p: Plate) => Poly[];
  /** engraving on the outer face */
  detail?: (p: Plate) => void;
  /** keep this plate whole at a corner (the neighbour stops short) */
  keep?: boolean;
}

export interface AxleDef {
  /** position along the car and wheel radius */
  s: number;
  r: number;
  style: WheelStyle;
  /** extra room in the arch round the wheel */
  arch?: number;
  /** wheels stand clear of the body: the axle turns in the side panels, with hub spacers out to the wheel */
  open?: boolean;
  spacers?: number;
  /** engraved flare line round the arch (default on) */
  flare?: boolean;
}

export interface BodyOpts {
  L: number;
  /** outside width of the body */
  W: number;
  /** floor height (bottom face); raised to clear the axles when lower */
  zf?: number;
  start: Pt;
  skin: SkinSeg[];
  axles: AxleDef[];
  /** side windows (profile coordinates); trimmed so they stay clear of every plate */
  windows?: Poly[];
  /** added to the side silhouette */
  extra?: Poly[];
  /** cut from the side silhouette (outline notches, not openings) */
  trim?: Poly[];
  /** rounding of the silhouette corners */
  round?: number;
  paint?: Paint;
}

/** a skin plate: local x (a) runs along the outline, local y across the car from the left side */
export interface Plate {
  part: Part;
  seg: SkinSeg;
  P: Pt; Q: Pt; d: Pt; nIn: Pt; len: number;
  a0: number; a1: number;
  /** inside width (between the sides) */
  Wi: number;
  /** local point from a (along) and y (world, across the car: left +) */
  at: (a: number, y: number) => Pt;
  line: (pts: [number, number][], closed?: boolean) => void;
  ring: (a: number, y: number, r: number) => void;
  /** profile point of a plate position (outer face) */
  prof: (a: number) => Pt;
}

export interface WheelInfo { s: number; r: number; za: number; side: 1 | -1; y0: number; y1: number }

const sub2 = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const add2 = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const mul2 = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const len2 = (a: Pt) => Math.hypot(a[0], a[1]);

/** one closed polygon as shapes */
const S = (p: Poly) => solid([p]);

export class Body {
  kit: Kit;
  t: number;
  L: number;
  W: number;
  Wi: number;
  zf: number;
  o: BodyOpts;
  pts: Pt[];
  plates: Plate[] = [];
  /** profile footprint of every plate (outer face to inner face) */
  quads: Poly[] = [];
  silhouette: Shape[];
  openings: Shape[];
  windows: Shape[];
  left!: Part;
  right!: Part;
  floor!: Part;
  fs0 = 0;
  fs1 = 0;
  wheels: WheelInfo[] = [];
  private notches: { s0: number; s1: number; y: number }[] = [];
  private sideLines: { pts: Poly; closed: boolean }[] = [];

  constructor(kit: Kit, o: BodyOpts) {
    this.kit = kit;
    this.o = o;
    const t = (this.t = kit.t);
    this.L = o.L;
    this.W = o.W;
    this.Wi = o.W - 2 * t;
    this.pts = [o.start, ...o.skin.map((g) => g.to)];
    const hole = bearingR(t);
    const zMin = Math.max(...o.axles.map((a) => a.r + hole + 2.6));
    this.zf = Math.max(o.zf ?? 0, zMin);

    // plates along the outline, trimmed at the outside corners
    const raw = o.skin.map((seg, i) => {
      const P = this.pts[i], Q = this.pts[i + 1], v = sub2(Q, P), len = len2(v), d = mul2(v, 1 / len);
      return { seg, P, Q, d, nIn: [d[1], -d[0]] as Pt, len, a0: 0, a1: len };
    });
    for (let i = 0; i + 1 < raw.length; i++) {
      const A = raw[i], B = raw[i + 1];
      if (A.seg.open || B.seg.open) continue;
      const cr = A.d[0] * B.d[1] - A.d[1] * B.d[0], dt = A.d[0] * B.d[0] + A.d[1] * B.d[1];
      const th = Math.atan2(-cr, dt);
      if (th < 1e-3) continue; // inside corner: the plates meet at the outline and part inside
      const cut = (th <= Math.PI / 2 ? t * Math.sin(th) : t * Math.tan(th / 2)) + 0.05;
      const keepA = A.seg.keep || (!B.seg.keep && Math.abs(A.d[1]) <= Math.abs(B.d[1]));
      if (keepA) B.a0 += cut; else A.a1 -= cut;
    }
    for (const r of raw) {
      if (r.seg.open) continue;
      const q: Poly = [add2(r.P, mul2(r.d, r.a0)), add2(r.P, mul2(r.d, r.a1)), add2(add2(r.P, mul2(r.d, r.a1)), mul2(r.nIn, t)), add2(add2(r.P, mul2(r.d, r.a0)), mul2(r.nIn, t))];
      this.quads.push(q);
    }

    // silhouette: the outline grown by the lip, corners rounded, never closer than 1 mm to a plate
    const loop = solid([this.pts]);
    let sil = offsetShapes(unionShapes(loop, solid(o.extra || [])), LIP);
    const R = o.round ?? 3;
    if (R > 0) sil = offsetShapes(offsetShapes(sil, -R, true), R, true);
    sil = unionShapes(sil, offsetShapes(solid(this.quads), MARGIN, true));
    if (o.trim?.length) sil = diffShapes(sil, solid(o.trim));
    this.silhouette = sil;

    // windows stay clear of the plates' slots
    const clear = offsetShapes(loop, -(t + 1.6));
    this.windows = o.windows?.length ? intersectShapes(solid(o.windows), clear) : [];

    // wheel arches and bearing holes
    let openings: Shape[] = this.windows;
    for (const a of o.axles) {
      const za = a.r;
      if (a.open) openings = unionShapes(openings, S(circle(a.s, za, hole, 40)));
      else {
        const ra = a.r + (a.arch ?? 1.6);
        openings = unionShapes(openings, solid([circle(a.s, za, ra, 72), rect(a.s - ra, -60, a.s + ra, za)]));
      }
    }
    this.openings = openings;

    this.makeSides();
    this.makeFloor();
  }

  // ---------- coordinates ----------
  /** world point of a profile point at y */
  w(s: number, z: number, y: number): Vec3 { return [this.L / 2 - s, y, z]; }

  /** a region of a side panel (profile) is free for a slot: away from every opening, inside the silhouette */
  sideFree(poly: Poly) {
    const g = offsetShapes(S(poly), MARGIN);
    if (shapesArea(intersectShapes(g, this.openings)) > 0.01) return false;
    if (shapesArea(diffShapes(g, this.silhouette)) > 0.01) return false;
    return true;
  }

  /*
   * Tab centres along an edge of length len: about n of them, each w wide, at least `end` from both
   * ends, only where free(a) holds; spread as evenly as the free stretches allow.
   */
  pick(len: number, w: number, n: number, free: (a: number) => boolean, end = 2) {
    const lo = end + w / 2, hi = len - end - w / 2;
    if (hi < lo) return [];
    const cand: number[] = [];
    for (let a = lo; a <= hi + 1e-9; a += 0.5) if (free(a)) cand.push(a);
    if (!cand.length) return [];
    const out: number[] = [];
    const want = n <= 1 ? [(lo + hi) / 2] : Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));
    for (const x of want) {
      let best = -1, bd = Infinity;
      for (const c of cand) {
        if (out.some((o) => Math.abs(o - c) < w + 4)) continue;
        const dd = Math.abs(c - x);
        if (dd < bd) { bd = dd; best = c; }
      }
      if (best >= 0 && bd < (hi - lo) / Math.max(1, n - 1) * 0.6 + 1) out.push(best);
    }
    return out.sort((a, b) => a - b);
  }

  /** tab count and width for an edge */
  plan(len: number, max = 3) {
    const t = this.t;
    const w = Math.max(1.8 * t, Math.min(3.2 * t, len * 0.16));
    const n = Math.max(1, Math.min(max, Math.floor(len / (w + 7 * t)) + 1));
    return { w, n };
  }

  // ---------- side panels ----------
  private makeSides() {
    const t = this.t, L = this.L, W = this.W;
    const outline = this.silhouette;
    const mk = (side: 1 | -1) => {
      const mirror = (p: Poly): Poly => (side > 0 ? p : p.map(([s, z]): Pt => [L - s, z]));
      const fr = side > 0
        ? frame([L / 2, W / 2 - t, 0], [-1, 0, 0], [0, 0, 1])
        : frame([-L / 2, -(W / 2 - t), 0], [1, 0, 0], [0, 0, 1]);
      const p = this.kit.part({
        code: side > 0 ? 'B1' : 'B2', name: side > 0 ? 'Left side' : 'Right side', step: side > 0 ? 5 : 7, frame: fr,
        tags: { paint: this.o.paint || 'body', mirror: side < 0 },
      });
      for (const sh of outline) p.add(mirror(sh.outer));
      for (const sh of outline) for (const h of sh.holes) p.sub(mirror(h));
      for (const sh of this.openings) { p.sub(mirror(sh.outer)); }
      return p;
    };
    this.left = mk(1);
    this.right = mk(-1);
  }

  /** engraving on both sides, drawn in profile coordinates (the right side gets the mirror image) */
  sideLine(pts: Poly, closed = false) {
    this.sideLines.push({ pts, closed });
    this.left.engrave(pts, closed);
    this.right.engrave(pts.map(([s, z]): Pt => [this.L - s, z]), closed);
  }

  /** an extra opening in both sides (profile coordinates) */
  sideHole(poly: Poly) {
    this.openings = unionShapes(this.openings, S(poly));
    this.left.sub(poly);
    this.right.sub(poly.map(([s, z]): Pt => [this.L - s, z]));
  }

  /** profile point of the top of the silhouette above s (for laying out engraving) */
  topAt(s: number) {
    let best = -Infinity;
    for (const sh of this.silhouette) {
      const r = sh.outer;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [x1, y1] = r[j], [x2, y2] = r[i];
        if ((x1 - s) * (x2 - s) <= 0 && x1 !== x2) best = Math.max(best, y1 + ((s - x1) * (y2 - y1)) / (x2 - x1));
      }
    }
    return best;
  }

  // ---------- floor ----------
  private makeFloor() {
    const t = this.t, zf = this.zf, Wi = this.Wi, L = this.L;
    // the floor runs between the low plates at the front and back, inside the silhouette
    const band = S(rect(-50, zf - 0.2, L + 50, zf + t + 0.2));
    let s0 = -Infinity, s1 = Infinity;
    for (const q of this.quads) {
      const hit = intersectShapes(S(q), band);
      if (!hit.length) continue;
      const b = bbox(hit.map((h) => h.outer));
      if ((b.x0 + b.x1) / 2 < L / 2) s0 = Math.max(s0, b.x1 + 0.2); else s1 = Math.min(s1, b.x0 - 0.2);
    }
    const inSil = intersectShapes(offsetShapes(this.silhouette, -LIP), band);
    if (inSil.length) {
      const b = bbox(inSil.map((h) => h.outer));
      s0 = Math.max(s0, b.x0);
      s1 = Math.min(s1, b.x1);
    }
    this.fs0 = s0; this.fs1 = s1;
    const fr = frame([L / 2, Wi / 2, zf], [-1, 0, 0], [0, -1, 0]);
    this.floor = this.kit.part({ code: 'F1', name: 'Floor', step: 1, frame: fr, outline: rect(s0, 0, s1, Wi), tags: { paint: 'chassis' } });
  }

  /** floor local point from s and y */
  floorAt(s: number, y: number): Pt { return [s, this.Wi / 2 - y]; }

  /** tabs from the floor's long edges into the sides, clear of the arches */
  private floorTabs() {
    const t = this.t, zf = this.zf, len = this.fs1 - this.fs0;
    const { w } = this.plan(len);
    const n = Math.max(2, Math.min(6, Math.round(len / 34)));
    const free = (a: number) => {
      const s = this.fs0 + a;
      if (this.notches.some((nn) => s + w / 2 > nn.s0 - 1 && s - w / 2 < nn.s1 + 1)) return false;
      return this.sideFree(rect(s - w / 2, zf, s + w / 2, zf + t));
    };
    const at = this.pick(len, w, n, free, 4);
    if (!at.length) this.kit.warnings.push('floor: no tab into the sides');
    const fr = at.map((a) => a / len);
    const Wi = this.Wi;
    // the floor's left edge is local y = 0, the right edge y = Wi
    this.tabsAt(this.floor, [this.fs0, 0], [this.fs1, 0], fr, w, this.left);
    this.tabsAt(this.floor, [this.fs1, Wi], [this.fs0, Wi], fr.map((f) => 1 - f), w, this.right);
  }

  tabsAt(owner: Part, a: Pt, b: Pt, fracs: number[], w: number, target: Part) {
    if (fracs.length) this.kit.tabs(owner, a, b, fracs, w, target);
  }

  // ---------- skin ----------
  /** the plates along the outline (call once, after the interior) */
  skin() {
    const t = this.t, Wi = this.Wi;
    const o = this.o;
    let qi = 0;
    o.skin.forEach((seg, i) => {
      if (seg.open) return;
      const P = this.pts[i], Q = this.pts[i + 1], v = sub2(Q, P), len = len2(v), d = mul2(v, 1 / len);
      const nIn: Pt = [d[1], -d[0]];
      const quad = this.quads[qi++];
      // a0 / a1 from the quad (the corner trimming happened in the constructor)
      const a0 = (quad[0][0] - P[0]) * d[0] + (quad[0][1] - P[1]) * d[1];
      const a1 = (quad[1][0] - P[0]) * d[0] + (quad[1][1] - P[1]) * d[1];
      const inner = add2(P, mul2(nIn, t));
      // u along the outline, n outwards, v = n x u = -y: local y runs from the left side (y = Wi/2) to the right
      const u: Vec3 = [-d[0], 0, d[1]], n: Vec3 = [d[1], 0, d[0]];
      const fr = { o: this.w(inner[0], inner[1], Wi / 2), u, v: [0, -1, 0] as Vec3, n };
      const code = seg.code || `K${this.plates.length + 1}`;
      const part = this.kit.part({ code, name: seg.name || 'Body panel', step: 6, frame: fr, outline: rect(a0, 0, a1, Wi), tags: { paint: seg.paint || o.paint || 'body' } });
      const pl: Plate = {
        part, seg, P, Q, d, nIn, len, a0, a1, Wi,
        at: (a, y) => [a, Wi / 2 - y],
        line: (pts, closed) => part.engrave(pts.map(([a, y]): Pt => [a, Wi / 2 - y]), closed),
        ring: (a, y, r) => part.engrave(circle(a, Wi / 2 - y, r, Math.max(16, Math.round(r * 5))), true),
        prof: (a) => add2(P, mul2(d, a)),
      };
      if (seg.glass) for (const g of seg.glass(pl)) part.sub(g);
      // tabs into both sides, where the side has wood round the slot
      const L2 = a1 - a0;
      const { w, n: nt } = this.plan(L2);
      const free = (a: number) => {
        const c = a0 + a;
        const q: Poly = [add2(P, mul2(d, c - w / 2)), add2(P, mul2(d, c + w / 2)), add2(add2(P, mul2(d, c + w / 2)), mul2(nIn, t)), add2(add2(P, mul2(d, c - w / 2)), mul2(nIn, t))];
        return this.sideFree(q);
      };
      const at = this.pick(L2, w, nt, free, Math.min(t + 1, L2 * 0.2));
      if (!at.length) this.kit.warnings.push(`${code}: no tab into the sides`);
      const fr0 = at.map((a) => a / L2);
      this.tabsAt(part, [a0, 0], [a1, 0], fr0, w, this.left);
      this.tabsAt(part, [a1, Wi], [a0, Wi], fr0.map((f) => 1 - f), w, this.right);
      seg.detail?.(pl);
      this.plates.push(pl);
    });
    this.floorTabs();
    return this.plates;
  }

  plate(code: string) { return this.plates.find((p) => p.part.code === code)!; }

  /** the plate under the outline at s whose outline is highest there (for parts that stand on the skin) */
  plateAt(s: number) {
    let best: Plate | null = null, bz = -Infinity;
    for (const p of this.plates) {
      const s0 = p.prof(p.a0)[0], s1 = p.prof(p.a1)[0];
      if ((s - s0) * (s - s1) > 0) continue;
      const a = Math.abs(p.d[0]) < 1e-6 ? p.a0 : (s - p.P[0]) / p.d[0];
      const z = p.prof(a)[1];
      if (z > bz) { bz = z; best = p; }
    }
    return best;
  }

  /** height of the inner faces of the plates above s (the lowest of them), for what stands under them */
  innerTop(s0: number, s1: number) {
    const t = this.t;
    let z = Infinity;
    for (const q of this.quads) {
      const xs = q.map((p) => p[0]);
      if (Math.max(...xs) < s0 || Math.min(...xs) > s1) continue;
      const cy = (q[0][1] + q[1][1]) / 2;
      if (cy < this.zf + t + 4) continue; // low plates at the ends of the car
      // the plate's lowest point over [s0, s1]
      const hit = intersectShapes(S(q), S(rect(s0, -10, s1, 1e3)));
      for (const h of hit) for (const p of h.outer) z = Math.min(z, p[1]);
    }
    return z;
  }

  // ---------- inside ----------
  /*
   * A cross wall standing on the floor at s (its middle), tabbed into the floor and both sides.
   * top: the top edge as a polyline over y (left to right, world y), or a height.
   */
  bulkhead({ s, top, code, name, step = 3, face = 'back', paint = 'inside', holes = [], sideTabs = true }: {
    s: number; top: number | Pt[]; code: string; name: string; step?: number; face?: 'front' | 'back'; paint?: Paint; holes?: Poly[]; sideTabs?: boolean;
  }) {
    const t = this.t, Wi = this.Wi, zf = this.zf, z0 = zf + t;
    const xb = this.L / 2 - s;
    // local x from the right side (front face) or the left side (back face); local y = z
    const fr = face === 'front'
      ? frame([xb - t / 2, -Wi / 2, 0], [0, 1, 0], [0, 0, 1])
      : frame([xb + t / 2, Wi / 2, 0], [0, -1, 0], [0, 0, 1]);
    const ly = (y: number) => (face === 'front' ? y + Wi / 2 : Wi / 2 - y);
    let outline: Poly;
    if (typeof top === 'number') outline = rect(0, z0, Wi, top);
    else {
      const edge = top.map(([y, z]): Pt => [Math.min(Wi, Math.max(0, ly(y))), z]).sort((a, b) => a[0] - b[0]);
      if (edge[0][0] > 0) edge.unshift([0, edge[0][1]]);
      if (edge[edge.length - 1][0] < Wi) edge.push([Wi, edge[edge.length - 1][1]]);
      outline = [[0, z0], [Wi, z0], ...edge.reverse()];
    }
    const p = this.kit.part({ code, name, step, frame: fr, outline, tags: { paint } });
    for (const h of holes) p.sub(h.map(([y, z]): Pt => [ly(y), z]));
    // height of the top edge where it meets each side
    const endZ = (x: number) => Math.min(...outline.filter((q) => Math.abs(q[0] - x) < 1e-6 && q[1] > z0 + 1e-6).map((q) => q[1]));
    const hgt = Math.min(endZ(0), endZ(Wi)) - z0;
    // into the floor
    const fw = Math.min(3.2 * t, Wi * 0.18);
    this.kit.tabs(p, [0, z0], [Wi, z0], Wi > 50 ? [0.22, 0.78] : [0.5], fw, this.floor);
    if (sideTabs && hgt > 6) {
      const sw = Math.min(2.6 * t, hgt * 0.4);
      const free = (a: number) => this.sideFree(rect(s - t / 2, z0 + a - sw / 2, s + t / 2, z0 + a + sw / 2));
      const at = this.pick(hgt, sw, hgt > 34 ? 2 : 1, free, 1.5);
      const fr0 = at.map((a) => a / hgt);
      const [ta, tb] = face === 'front' ? [this.right, this.left] : [this.left, this.right];
      this.tabsAt(p, [0, z0], [0, z0 + hgt], fr0, sw, ta);
      this.tabsAt(p, [Wi, z0], [Wi, z0 + hgt], fr0, sw, tb);
    }
    const api = {
      part: p,
      line: (pts: Pt[], closed = false) => p.engrave(pts.map(([y, z]): Pt => [ly(y), z]), closed),
      ring: (y: number, z: number, r: number) => p.engrave(circle(ly(y), z, r, Math.max(16, Math.round(r * 5))), true),
    };
    return api;
  }

  /*
   * A seat: a back standing on the floor at sb (its middle), a cushion reaching forward to sf at
   * height zc (its top) with tabs into the back and the sides. Bucket seats: give `buckets` (the y
   * of each seat centre) and their width; the back then gets a headrest over each.
   */
  seat({ sb, sf, zc, zt, code, name = 'Seat back', cushion, buckets, bw, step = 3 }: {
    sb: number; sf: number; zc: number; zt: number; code: string; name?: string; cushion: string; buckets?: number[]; bw?: number; step?: number;
  }) {
    const t = this.t, Wi = this.Wi;
    let top: number | Pt[] = zt;
    if (buckets?.length) {
      const w = bw ?? Wi / buckets.length - 6;
      const zs = zc + (zt - zc) * 0.62;
      const e: Pt[] = [[Wi / 2, zs]];
      for (const y of buckets.slice().sort((a, b) => b - a)) {
        const r = Math.min(w * 0.22, (zt - zs) * 0.9);
        e.push([y + w / 2, zs], [y + w / 2, zt - (zt - zs) * 0.45], [y + w * 0.3, zt - 0.4], [y + r * 0.7, zt], [y - r * 0.7, zt], [y - w * 0.3, zt - 0.4], [y - w / 2, zt - (zt - zs) * 0.45], [y - w / 2, zs]);
      }
      e.push([-Wi / 2, zs]);
      top = e;
    }
    const back = this.bulkhead({ s: sb, top, code, name, step, face: 'front' });
    // cushion: horizontal, its top at zc, from the front face of the back forward to sf.
    // local x = s1 - s (0 at the back), local y = y + Wi/2 (0 at the right side)
    const z = zc - t, s1 = sb - t / 2, s0 = sf;
    const fr = frame([this.L / 2 - s1, -Wi / 2, z], [1, 0, 0], [0, 1, 0]);
    const len = s1 - s0;
    const c = this.kit.part({ code: cushion, name: 'Seat', step, frame: fr, outline: rect(0, 0, len, Wi), tags: { paint: 'inside' } });
    this.kit.tabs(c, [0, 0], [0, Wi], Wi > 50 ? [0.25, 0.75] : [0.5], Math.min(3 * t, Wi * 0.16), back.part);
    const sw = Math.min(3 * t, len * 0.3);
    const free = (a: number) => this.sideFree(rect(s1 - a - sw / 2, z, s1 - a + sw / 2, z + t));
    const at = this.pick(len, sw, 1, free, t + 1.5);
    const fr0 = at.map((a) => a / len);
    this.tabsAt(c, [0, 0], [len, 0], fr0, sw, this.right);
    this.tabsAt(c, [len, Wi], [0, Wi], fr0.map((f) => 1 - f), sw, this.left);
    if (!at.length) {
      // no room in the sides: a seat base under the front edge carries the cushion
      this.bulkhead({ s: s0 + t / 2 + 0.5, top: z, code: code.replace(/\d+$/, (m) => String(+m + 50)), name: 'Seat base', step, face: 'front', sideTabs: true });
    }
    return { back, cushion: c };
  }

  // ---------- running gear ----------
  /** axle frames, axles and wheels (call after the floor) */
  running() {
    const t = this.t, W = this.W, Wi = this.Wi, zf = this.zf, L = this.L;
    const hole = bearingR(t), sq = gripHole(t);
    const codes = new Map<string, string>();
    let wheelN = 0, frameN = 0;
    for (const a of this.o.axles) {
      const za = a.r, xa = L / 2 - a.s;
      const spin = { o: [xa, 0, za] as Vec3, axis: [0, 1, 0] as Vec3, r: a.r };
      let yWheel: number; // inner face of the wheel back, left side
      if (!a.open) {
        // ----- axle frame under the floor: two bearers and a bridge -----
        const yb0 = W / 2 - 2 * t - BEARER_GAP; // bearer inner face
        yWheel = yb0 + t + RUN;
        // the wheel cuts into the floor band: notch the floor edge there
        const dz = zf - za;
        const hw = dz < a.r ? Math.sqrt(a.r * a.r - dz * dz) : 0;
        if (hw > 0) {
          const s0 = a.s - hw - 0.8, s1 = a.s + hw + 0.8, y = yWheel - 0.5;
          this.notches.push({ s0, s1, y });
          // local floor coords: y_local = Wi/2 - y_world
          this.floor.sub(rect(s0, -5, s1, Wi / 2 - y));
          this.floor.sub(rect(s0, Wi / 2 + y, s1, Wi + 5));
        }
        const tw = 5;
        const tabC = Math.max(hw + 0.8 + 1.2 + tw / 2, hole + 2.5 + tw / 2);
        const bl = tabC + tw / 2 + 2.5;
        const zb = za - hole - 2.6;
        const dB = t / 2 + hole + 1.6; // bridge offset from the axle, towards the middle of the car
        const dir = a.s < L / 2 ? 1 : -1;
        const sBr = a.s + dir * dB;
        const key = `${bl.toFixed(2)}|${(zf - za).toFixed(2)}`;
        if (!codes.has('A' + key)) codes.set('A' + key, `A${++frameN}`);
        const code = codes.get('A' + key)!, rcode = code.replace('A', 'R');
        const bearers = ([1, -1] as const).map((side) => {
          const fr = side > 0 ? frame([L / 2, yb0, 0], [-1, 0, 0], [0, 0, 1]) : frame([-L / 2, -yb0, 0], [1, 0, 0], [0, 0, 1]);
          const m = (s: number) => (side > 0 ? s : L - s);
          const p = this.kit.part({ code, name: 'Axle bearer', step: 2, frame: fr, outline: rect(Math.min(m(a.s - bl), m(a.s + bl)), zb, Math.max(m(a.s - bl), m(a.s + bl)), zf), tags: { paint: 'chassis', how: 'frame' } });
          p.sub(circle(m(a.s), za, hole, 40));
          // into the floor at both ends
          const x0 = Math.min(m(a.s - bl), m(a.s + bl)), span = 2 * bl;
          this.kit.tabs(p, [x0, zf], [x0 + span, zf], [(bl - tabC) / span, (bl + tabC) / span], tw, this.floor);
          return p;
        });
        // bridge: a cross wall between the bearers, hanging from the floor
        const xbr = L / 2 - sBr;
        const fr = frame([xbr - t / 2, -yb0, 0], [0, 1, 0], [0, 0, 1]);
        const br = this.kit.part({ code: rcode, name: 'Axle bridge', step: 2, frame: fr, outline: rect(0, zb, 2 * yb0, zf), tags: { paint: 'chassis', how: 'frame' } });
        const bw = Math.min(3 * t, yb0 * 0.3);
        this.kit.tabs(br, [0, zf], [2 * yb0, zf], 2 * yb0 > 40 ? [0.25, 0.75] : [0.5], bw, this.floor);
        const hgt = zf - zb, sw = Math.min(2.4 * t, hgt * 0.5);
        this.kit.tabs(br, [0, zb], [0, zf], [0.5], sw, bearers[1]); // local x = 0 is the right (-y) bearer
        this.kit.tabs(br, [2 * yb0, zb], [2 * yb0, zf], [0.5], sw, bearers[0]);
      } else {
        // the axle turns in the side panels; hub spacers set the wheels out
        yWheel = W / 2 + RUN + (a.spacers ?? 0) * t;
      }
      // ----- axle -----
      const yOut = yWheel + 2 * t;
      const La = 2 * (yOut + 0.8);
      this.kit.part({
        code: 'X1', name: 'Axle', step: 8, frame: frame([xa - t / 2, -La / 2, za - t / 2], [0, 1, 0], [0, 0, 1]),
        outline: rect(0, 0, La, t), tags: { paint: 'chassis', spin, fit: 'axle' },
      });
      // ----- wheels -----
      const rk = a.r.toFixed(2) + a.style;
      if (!codes.has('W' + rk)) { codes.set('W' + rk, `W${++wheelN}`); codes.set('V' + rk, `W${++wheelN}`); }
      const cBack = codes.get('W' + rk)!, cFace = codes.get('V' + rk)!;
      const art = wheelArt(a.style, a.r, sq);
      for (const side of [1, -1] as const) {
        const layers: [string, string, 'back' | 'face', number][] = [[cBack, 'Wheel back', 'back', yWheel], [cFace, 'Wheel face', 'face', yWheel + t]];
        if (a.open) for (let k = 0; k < (a.spacers ?? 0); k++) layers.unshift(['H1', 'Hub spacer', 'back', W / 2 + RUN + k * t]);
        for (const [code, name, kind, y0] of layers) {
          const fr = side > 0
            ? frame([xa, y0, za], [-1, 0, 0], [0, 0, 1])
            : frame([xa, -y0, za], [1, 0, 0], [0, 0, 1]);
          const isHub = code === 'H1';
          const shape = isHub ? { cut: [circle(0, 0, Math.min(a.r * 0.45, hole + 5), 40)], holes: [rect(-sq / 2, -sq / 2, sq / 2, sq / 2)], lines: [] as Poly[] } : art[kind];
          const p = this.kit.part({ code, name, step: 9, frame: fr, outline: shape.cut[0], tags: { paint: isHub ? 'chassis' : kind === 'face' ? 'tyre' : 'tyre', spin, fit: 'wheel' } });
          for (const c of shape.cut.slice(1)) p.add(c);
          for (const h of shape.holes) p.sub(h);
          for (const l of shape.lines) p.engrave(l);
        }
        this.wheels.push({ s: a.s, r: a.r, za, side, y0: yWheel, y1: yWheel + 2 * t });
      }
      // arch flare engraved round the arch
      if (!a.open && a.flare !== false) {
        const ra = a.r + (a.arch ?? 1.6);
        const fl: Poly = [];
        for (let i = 0; i <= 48; i++) {
          const ang = (Math.PI * i) / 48;
          fl.push([a.s + (ra + 2.2) * Math.cos(ang), za + (ra + 2.2) * Math.sin(ang)]);
        }
        this.sideLine(fl);
      }
    }
  }

  // ---------- bumpers and details ----------
  /*
   * A bumper: a horizontal bar at height z (its bottom), reaching `depth` out in front of (or
   * behind) the end plate and `over` beyond the sides; two tabs go into the end plate.
   */
  bumper(end: 'front' | 'rear', { z, depth, over = 2, code, round = 2.5, paint = 'trim' }: { z: number; depth: number; over?: number; code: string; round?: number; paint?: Paint }) {
    const t = this.t, Wi = this.Wi, W = this.W, L = this.L;
    // the plate the bar meets, and where its outer face is at the bar's height
    const zc = z + t / 2;
    let best: { pl: Plate; s: number } | null = null;
    for (const pl of this.plates) {
      const p0 = pl.prof(pl.a0), p1 = pl.prof(pl.a1);
      if ((zc - p0[1]) * (zc - p1[1]) > 0 || Math.abs(p1[1] - p0[1]) < 1e-6) continue;
      const k = (zc - p0[1]) / (p1[1] - p0[1]);
      const s = p0[0] + (p1[0] - p0[0]) * k;
      if (end === 'front' ? s > L / 2 : s < L / 2) continue;
      if (!best || (end === 'front' ? s < best.s : s > best.s)) best = { pl, s };
    }
    if (!best) { this.kit.warnings.push(`bumper ${end}: no plate at its height`); return null; }
    const { pl } = best;
    // the outer face over the bar's thickness: the bar's edge meets the face where it stands out most
    const sAt = (zz: number) => { const p0 = pl.prof(pl.a0), p1 = pl.prof(pl.a1); return p0[0] + ((p1[0] - p0[0]) * (zz - p0[1])) / (p1[1] - p0[1]); };
    const sEdge = end === 'front' ? Math.min(sAt(z), sAt(z + t)) : Math.max(sAt(z), sAt(z + t));
    // the sides stand out LIP beyond the plate: the bar's ends stop at the side panels' edge
    const band = intersectShapes(this.silhouette, S(rect(-50, z - 0.1, L + 50, z + t + 0.1)));
    const bb = bbox(band.map((b) => b.outer));
    const sSide = end === 'front' ? bb.x0 - 0.3 : bb.x1 + 0.3;
    const sgn = end === 'front' ? -1 : 1; // outwards along s
    // plan outline in (s, y): central part reaches the plate, outer parts the side edge
    const yo = W / 2 + over, yi = Wi / 2 - 0.05;
    const far = sEdge + sgn * depth;
    const r = Math.min(round, depth * 0.45);
    // the sides stand out beyond the plate: the bar is as wide as the gap between them, unless it
    // reaches out past their edge, where it widens beyond the body
    const plan: Pt[] = sgn * (sSide - sEdge) < depth - 1.2
      ? [[sEdge, -yi], [sEdge, yi], [sSide, yi], [sSide, yo - r], [far - sgn * r, yo], [far, yo - r], [far, -yo + r], [far - sgn * r, -yo], [sSide, -yo + r], [sSide, -yi]]
      : [[sEdge, -yi], [sEdge, yi], [far - sgn * r, yi], [far, yi - r], [far, -yi + r], [far - sgn * r, -yi]];
    // local: x = s, y = Wi/2 - y (floor-like frame), at height z
    const fr = frame([L / 2, Wi / 2, z], [-1, 0, 0], [0, -1, 0]);
    const p = this.kit.part({ code, name: end === 'front' ? 'Front bumper' : 'Rear bumper', step: 10, frame: fr, outline: plan.map(([s, y]): Pt => [s, Wi / 2 - y]), tags: { paint } });
    // tabs into the plate along the inner edge
    const tw = Math.min(3 * t, Wi * 0.14);
    const A: Pt = [sEdge, Wi / 2 + yi], B: Pt = [sEdge, Wi / 2 - yi];
    this.kit.tabs(p, end === 'front' ? B : A, end === 'front' ? A : B, [0.25, 0.75], tw, pl.part);
    return p;
  }

  /** a part standing on a plate's outer face (roof rack rail, sign, spoiler post): tabs go into the plate */
  onPlate(pl: Plate, part: Part, a: Pt, b: Pt, fracs: number[], w: number) {
    this.kit.tabs(part, a, b, fracs, w, pl.part);
  }

  /** check that a profile point lies inside the side (for the cars' own layout checks) */
  inside(s: number, z: number) { return insideShapes(this.silhouette, s, z); }
}

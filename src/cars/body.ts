/*
 * Body: what every car is built from.
 *
 * Profile coordinates: s runs from the front of the car (s = 0) to the back (s = L), z up from
 * the table. World: mm, Z up, x = L / 2 - s (the car faces +x), y across, the left side at +y.
 * Everything a car draws on its sides is drawn once in profile coordinates.
 *
 * Construction, 3 mm sheet, every edge that meets another part is a tab through a slot:
 *   - two structural sides (B1, B2) carry the outline, the window openings and every slot.
 *   - the shell: panels along the outline from the front valance over the bonnet, windscreen and
 *     roof to the tail. Straight runs are flat plates; curved runs are one bent panel with flex
 *     cuts, so the bodywork follows the real curves. Their tabs go into the sides, flush with the
 *     outline. Where two panels meet at a corner, the steeper one stops short.
 *   - outer body sides (B3, B4) are glued over the structural sides below the waistline: they hide
 *     every tab end and stand 3 mm proud of the cabin, like the shoulder of a real car. Fenders and
 *     arch flares add another 3 mm round the wheels.
 *   - the floor (F1) runs between the sides above the axles. Under it hang the axle frames: two
 *     bearers (A) with round bearing holes and a bridge (R), all tabbed into the floor.
 *   - square axles (X1) turn in the bearings; each wheel is three discs (tyre, rim, hubcap) pressed
 *     onto the square axle, so wheels and axle turn together.
 *   - inside: dashboard, steering wheel on its column, seats, all tabbed.
 */
import { Kit, type Part } from '../geom/kit';
import { frame } from '../geom/vec';
import { rect, circle, solid, offsetShapes, unionShapes, diffShapes, intersectShapes, shapesArea, bbox, insideShapes } from '../geom/poly';
import type { Frame, Poly, Pt, Shape, Vec3 } from '../types';
import { pocket, wheelArt, type WheelStyle } from './wheels';

/** gap between a structural side and the axle bearer inside it */
const BEARER_GAP = 1.6;
/** running clearance between a turning wheel and what it turns against */
const RUN = 0.3;
/** radius of a bearing hole: a t x t square axle turns freely in it */
export const bearingR = (t: number) => (t * Math.SQRT2) / 2 + 0.3;
/** side of the square hole that grips the axle or a peg (press fit) */
export const gripHole = (t: number) => t - 0.08;
/** wood kept round a slot or between openings */
const MARGIN = 1.0;

export type Paint = 'body' | 'roof' | 'trim' | 'glass' | 'tyre' | 'inside' | 'chassis' | 'accent' | 'lamp' | 'red';

export interface PanelDef {
  /** outer face line (profile coordinates), front to back along the outline */
  path: Pt[];
  code: string;
  name: string;
  paint?: Paint;
  /** no panel here (open cockpit, pickup bed): the outline still bounds the sides */
  open?: boolean;
  /** window openings, in panel coordinates (see Panel) */
  glass?: (p: Panel) => Poly[];
  /** engraving and parts on the panel */
  detail?: (p: Panel) => void;
  /** keep this panel whole at its corners */
  keep?: boolean;
}

export interface AxleDef {
  s: number;
  r: number;
  style: WheelStyle;
  /** room in the arch round the wheel */
  arch?: number;
  /** the wheels stand clear of the body (open-wheel racer): the axle turns in the sides */
  open?: boolean;
  spacers?: number;
  /** which spacer place (0, 1 ...) holds a fixed upright instead (open wheels with wishbones) */
  upright?: number;
  /** radius of the hub spacers */
  hub?: number;
  /** hubcap radius as a share of the wheel radius (0: none) */
  cap?: number;
}

export interface BodyOpts {
  L: number;
  /** outside width of the structural sides (the cabin); the outer body sides add t each */
  W: number;
  /** floor height, raised to clear the axles when lower */
  zf?: number;
  panels: PanelDef[];
  /** the underside from the back end of the outline to its front end (default: straight) */
  bottom?: Pt[];
  axles: AxleDef[];
  /** side windows (profile coordinates), trimmed to stay clear of the panels */
  windows?: Poly[];
  /** the outer body sides stop under this line (the waistline), front to back */
  belt?: Pt[];
  /** added to the outer body sides (fender tops, running boards, sills) */
  outer?: Poly[];
  /** cut from the outer body sides */
  outerCut?: Poly[];
}

/** a shell panel: local x (a) along the outline, local y (b) across the car from the left side */
export interface Panel {
  part: Part;
  def: PanelDef;
  a0: number; a1: number;
  Wi: number;
  flat: boolean;
  /** profile point of the outer face at a */
  at: (a: number) => Pt;
  /** local point from a and y (world y, left +) */
  loc: (a: number, y: number) => Pt;
  /** engraving in (a, y) */
  line: (pts: [number, number][]) => void;
  ring: (a: number, y: number, r: number) => void;
  /** a of the outer-face point at profile height z, or null */
  aAtZ: (z: number) => number | null;
  /** a of the outer-face point at profile position s, or null */
  aAtS: (s: number) => number | null;
  /** frame on the outer surface at (a, y): u along, v across (towards -y), n out */
  surface: (a: number, y: number) => Frame;
}

export interface WheelInfo { s: number; r: number; za: number; y0: number; y1: number }

const sub2 = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const add2 = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const mul2 = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const len2 = (a: Pt) => Math.hypot(a[0], a[1]);
const S = (p: Poly) => solid([p]);
const norm2 = (a: Pt): Pt => { const l = len2(a) || 1; return [a[0] / l, a[1] / l]; };
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const madd = (o: Vec3, ...terms: [Vec3, number][]): Vec3 => terms.reduce((p, [v, k]) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k] as Vec3, o);

/** a polyline resampled every `step` mm, corners kept */
function resample(path: Pt[], step: number) {
  const out: Pt[] = [path[0]];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1], l = len2(sub2(b, a)), n = Math.max(1, Math.ceil(l / step));
    for (let k = 1; k <= n; k++) out.push(add2(a, mul2(sub2(b, a), k / n)));
  }
  return out;
}

/** a panel's line: outer, mid and inner points, inward normals, arc length along the mid line */
interface Line { outer: Pt[]; mid: Pt[]; inner: Pt[]; nIn: Pt[]; acc: number[]; straight: boolean }
function lineOf(path: Pt[], t: number): Line {
  const P = path.length > 2 ? resample(path, 1) : path;
  const n = P.length;
  const dirs: Pt[] = [];
  for (let i = 0; i + 1 < n; i++) dirs.push(norm2(sub2(P[i + 1], P[i])));
  const nIn = P.map((_, i) => {
    const d = i === 0 ? dirs[0] : i === n - 1 ? dirs[n - 2] : norm2(add2(dirs[i - 1], dirs[i]));
    return [d[1], -d[0]] as Pt;
  });
  const mid = P.map((p, i) => add2(p, mul2(nIn[i], t / 2)));
  const inner = P.map((p, i) => add2(p, mul2(nIn[i], t)));
  const acc = [0];
  for (let i = 1; i < n; i++) acc.push(acc[i - 1] + len2(sub2(mid[i], mid[i - 1])));
  const A = P[0], B = P[n - 1], ch = norm2(sub2(B, A));
  const straight = P.every((p) => Math.abs((p[0] - A[0]) * ch[1] - (p[1] - A[1]) * ch[0]) < 0.12);
  return { outer: P, mid, inner, nIn, acc, straight };
}
function along(L: Line, a: number, key: 'outer' | 'mid' | 'inner' | 'nIn'): Pt {
  const A = L.acc, arr = L[key], n = arr.length;
  if (a <= A[0] || a >= A[n - 1]) {
    const end = a <= A[0];
    const i0 = end ? 0 : n - 1, i1 = end ? 1 : n - 2;
    if (key === 'nIn') return arr[i0];
    const d = norm2(sub2(arr[i0], arr[i1]));
    return add2(arr[i0], mul2(d, end ? A[0] - a : a - A[n - 1]));
  }
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m] <= a) lo = m; else hi = m; }
  const f = (a - A[lo]) / Math.max(1e-9, A[hi] - A[lo]);
  return add2(mul2(arr[lo], 1 - f), mul2(arr[hi], f));
}
/** the panel's cross-section between a0 and a1 (outer face to inner face), profile coordinates */
function footprint(L: Line, a0: number, a1: number, t: number): Poly {
  const out: Pt[] = [], inn: Pt[] = [];
  const n = Math.max(1, Math.ceil((a1 - a0) / 1));
  for (let k = 0; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n, m = along(L, a, 'mid'), nn = norm2(along(L, a, 'nIn'));
    out.push(add2(m, mul2(nn, -t / 2)));
    inn.push(add2(m, mul2(nn, t / 2)));
  }
  return [...out, ...inn.reverse()];
}

export class Body {
  kit: Kit;
  t: number;
  L: number;
  W: number;
  Wi: number;
  zf: number;
  o: BodyOpts;
  loop: Pt[];
  lines: (Line | null)[] = [];
  cuts: { a0: number; a1: number }[] = [];
  panels: Panel[] = [];
  feet: Poly[] = [];
  outline: Shape[];
  openings: Shape[];
  windows: Shape[];
  outerShape: Shape[] = [];
  left!: Part;
  right!: Part;
  outerL: Part | null = null;
  outerR: Part | null = null;
  floor!: Part;
  fs0 = 0;
  fs1 = 0;
  wheels: WheelInfo[] = [];
  private notches: { s0: number; s1: number }[] = [];
  /** slots in the floor already taken (profile s and world y ranges), for parts placed later */
  floorBusy: { s0: number; s1: number; y0: number; y1: number }[] = [];

  constructor(kit: Kit, o: BodyOpts) {
    this.kit = kit;
    this.o = o;
    const t = (this.t = kit.t);
    this.L = o.L;
    this.W = o.W;
    this.Wi = o.W - 2 * t;
    const hole = bearingR(t);
    this.zf = Math.max(o.zf ?? 0, ...o.axles.map((a) => a.r + hole + 2.6));

    // the outline: every panel's outer line, then the underside back to the start
    const loop: Pt[] = [];
    for (const p of o.panels) { if (!loop.length) loop.push(p.path[0]); loop.push(...p.path.slice(1)); }
    if (o.bottom) loop.push(...o.bottom.slice(1, -1));
    this.loop = loop;

    // panel lines and the corners between them
    this.lines = o.panels.map((p) => (p.open ? null : lineOf(p.path, t)));
    this.cuts = this.lines.map((l) => ({ a0: 0, a1: l ? l.acc[l.acc.length - 1] : 0 }));
    for (let i = 0; i + 1 < o.panels.length; i++) {
      const A = this.lines[i], B = this.lines[i + 1];
      if (!A || !B) continue;
      const n = A.outer.length;
      const dA = norm2(sub2(A.outer[n - 1], A.outer[n - 2])), dB = norm2(sub2(B.outer[1], B.outer[0]));
      const cr = dA[0] * dB[1] - dA[1] * dB[0], dt = dA[0] * dB[0] + dA[1] * dB[1];
      const th = Math.atan2(-cr, dt);
      if (th < 1e-3) continue; // inside corner: the panels meet at the outline and part inside
      const cut = (th <= Math.PI / 2 ? t * Math.sin(th) : t * Math.tan(th / 2)) + 0.05;
      const pa = o.panels[i], pb = o.panels[i + 1];
      const keepA = pa.keep || (!pb.keep && Math.abs(dA[1]) <= Math.abs(dB[1]));
      if (keepA) this.cuts[i + 1].a0 += cut; else this.cuts[i].a1 -= cut;
    }
    this.lines.forEach((l, i) => { if (l) this.feet.push(footprint(l, this.cuts[i].a0, this.cuts[i].a1, t)); });

    // the structural side is exactly the outline; the panels sit flush in notches along its edge
    const loopShape = solid([loop]);
    this.outline = loopShape;
    const clear = offsetShapes(loopShape, -(t + 2.2));
    let wins = o.windows?.length ? intersectShapes(solid(o.windows), clear) : [];
    // pillars between windows keep at least 2 mm of wood beside the reveals of the outer sides
    for (let i = 0; i < 30 && wins.length > 1 && offsetShapes(wins, 1.3 + 1.0).length < wins.length; i++) wins = offsetShapes(wins, -0.2);
    this.windows = wins;
    let openings: Shape[] = this.windows;
    for (const a of o.axles) openings = unionShapes(openings, a.open ? S(circle(a.s, a.r, hole, 40)) : this.arch(a, 0));
    this.openings = openings;
    this.makeSides();
    this.makeFloor();
  }

  /** a wheel arch: the circle round the wheel and everything under it */
  arch(a: AxleDef, grow: number): Shape[] {
    const ra = a.r + (a.arch ?? 1.6) + grow;
    return solid([circle(a.s, a.r, ra, 90), rect(a.s - ra, -60, a.s + ra, a.r)]);
  }

  // ---------- coordinates ----------
  w(s: number, z: number, y: number): Vec3 { return [this.L / 2 - s, y, z]; }
  sideLocal(side: 1 | -1, p: Pt): Pt { return side > 0 ? p : [this.L - p[0], p[1]]; }
  mirror(side: 1 | -1, p: Poly): Poly { return side > 0 ? p : p.map(([s, z]): Pt => [this.L - s, z]); }

  /** a region of the structural side (profile) is free for a slot: clear of every opening (and inside it) */
  sideFree(poly: Poly, inside = false) {
    const g = offsetShapes(S(poly), MARGIN);
    if (shapesArea(intersectShapes(g, this.openings)) > 0.01) return false;
    if (inside && shapesArea(diffShapes(g, this.outline)) > 0.01) return false;
    return true;
  }

  /*
   * Tab centres along an edge of length len: about n of them, each w wide, at least `end` from both
   * ends, only where free(a) holds, spread as evenly as the free stretches allow.
   */
  pick(len: number, w: number, n: number, free: (a: number) => boolean, end = 2) {
    if (!Number.isFinite(len)) return [];
    const lo = end + w / 2, hi = len - end - w / 2;
    if (hi < lo) return [];
    const cand: number[] = [];
    for (let a = lo; a <= hi + 1e-9; a += 0.5) if (free(a)) cand.push(a);
    if (!cand.length) return [];
    const out: number[] = [];
    const want = n <= 1 ? [(lo + hi) / 2] : Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));
    const span = (hi - lo) / Math.max(1, n - 1);
    for (const x of want) {
      let best = -1, bd = Infinity;
      for (const c of cand) {
        if (out.some((q) => Math.abs(q - c) < w + 5)) continue;
        const dd = Math.abs(c - x);
        if (dd < bd) { bd = dd; best = c; }
      }
      if (best >= 0 && bd < span * 0.6 + 1) out.push(best);
    }
    return out.sort((a, b) => a - b);
  }

  // ---------- sides ----------
  private makeSides() {
    const t = this.t, L = this.L, W = this.W;
    const mk = (side: 1 | -1) => {
      const fr = side > 0 ? frame([L / 2, W / 2 - t, 0], [-1, 0, 0], [0, 0, 1]) : frame([-L / 2, -(W / 2 - t), 0], [1, 0, 0], [0, 0, 1]);
      const p = this.kit.part({ code: side > 0 ? 'B1' : 'B2', name: side > 0 ? 'Left side' : 'Right side', step: side > 0 ? 5 : 7, frame: fr, tags: { paint: 'body' } });
      for (const sh of this.outline) { p.add(this.mirror(side, sh.outer)); for (const h of sh.holes) p.sub(this.mirror(side, h)); }
      for (const sh of this.openings) p.sub(this.mirror(side, sh.outer));
      return p;
    };
    this.left = mk(1);
    this.right = mk(-1);
  }

  /*
   * The outer body sides: the whole outline (or the part under `belt`) plus the car's own additions,
   * minus the arches and the windows (with a reveal round each). They cover every tab end in the
   * structural sides. Glued onto the structural sides over their engraved outline.
   */
  outerSides({ arch = 0.8, paint = 'body' as Paint, reveal = 1.3 } = {}) {
    const L = this.L, W = this.W, o = this.o;
    let shape = unionShapes(solid([this.loop]), solid(o.outer || []));
    if (o.belt) shape = intersectShapes(shape, S([...o.belt, [L + 80, -80], [-80, -80]]));
    // round the windows it leaves a reveal of the structural side, like the rubber seal
    if (this.windows.length) shape = diffShapes(shape, offsetShapes(this.windows, reveal, true));
    for (const a of o.axles) shape = diffShapes(shape, a.open ? S(circle(a.s, a.r, bearingR(this.t) + 0.5, 40)) : this.arch(a, arch));
    if (o.outerCut?.length) shape = diffShapes(shape, solid(o.outerCut));
    shape = shape.filter((s) => shapesArea([s]) > 20);
    this.outerShape = shape;
    const mk = (side: 1 | -1) => {
      const fr = side > 0 ? frame([L / 2, W / 2, 0], [-1, 0, 0], [0, 0, 1]) : frame([-L / 2, -W / 2, 0], [1, 0, 0], [0, 0, 1]);
      const p = this.kit.part({ code: side > 0 ? 'B3' : 'B4', name: side > 0 ? 'Left body side' : 'Right body side', step: 8, frame: fr, tags: { paint, how: 'glue', onto: side > 0 ? 'B1' : 'B2' } });
      for (const sh of shape) { p.add(this.mirror(side, sh.outer)); for (const h of sh.holes) p.sub(this.mirror(side, h)); }
      const base = side > 0 ? this.left : this.right;
      for (const sh of shape) base.engrave(this.mirror(side, [...sh.outer, sh.outer[0]]));
      return p;
    };
    this.outerL = mk(1);
    this.outerR = mk(-1);
    return [this.outerL, this.outerR];
  }

  /*
   * The upper body sides for a two-tone car: the outline above `belt`, windows with their reveal.
   * Call outerSides first (it stops at the same belt).
   */
  upperSides({ paint = 'roof' as Paint, reveal = 1.3 } = {}) {
    const L = this.L, W = this.W, o = this.o;
    if (!o.belt) return [];
    let shape = diffShapes(solid([this.loop]), S([...o.belt, [L + 80, -80], [-80, -80]]));
    if (this.windows.length) shape = diffShapes(shape, offsetShapes(this.windows, reveal, true));
    shape = shape.filter((q) => shapesArea([q]) > 20);
    return ([1, -1] as const).map((side) => {
      const fr = side > 0 ? frame([L / 2, W / 2, 0], [-1, 0, 0], [0, 0, 1]) : frame([-L / 2, -W / 2, 0], [1, 0, 0], [0, 0, 1]);
      const p = this.kit.part({ code: side > 0 ? 'B11' : 'B12', name: side > 0 ? 'Left upper side' : 'Right upper side', step: 8, frame: fr, tags: { paint, how: 'glue', onto: side > 0 ? 'B1' : 'B2' } });
      for (const sh of shape) { p.add(this.mirror(side, sh.outer)); for (const h of sh.holes) p.sub(this.mirror(side, h)); }
      const base = side > 0 ? this.left : this.right;
      for (const sh of shape) base.engrave(this.mirror(side, [...sh.outer, sh.outer[0]]));
      return p;
    });
  }

  /*
   * A layer glued onto the outer body sides (a fender, an arch flare, a trim strip): `layer` 1 sits
   * on the outer body side, 2 on top of that. Its outline is engraved where it goes.
   */
  sideLayer(shape: Poly[], { code, name, layer = 1, paint = 'body' as Paint, step = 9, archGap = 0.8 }: { code: string; name: string; layer?: number; paint?: Paint; step?: number; archGap?: number }) {
    const t = this.t, L = this.L, W = this.W;
    let sh = solid(shape);
    for (const a of this.o.axles) if (!a.open) sh = diffShapes(sh, this.arch(a, archGap + layer * 0.5));
    sh = sh.filter((s) => shapesArea([s]) > 4);
    const out: Part[] = [];
    for (const side of [1, -1] as const) {
      const y0 = W / 2 + layer * t;
      const fr = side > 0 ? frame([L / 2, y0, 0], [-1, 0, 0], [0, 0, 1]) : frame([-L / 2, -y0, 0], [1, 0, 0], [0, 0, 1]);
      const p = this.kit.part({ code: side > 0 ? code : code.replace(/(\d+)$/, (m) => String(+m + 1)), name: (side > 0 ? 'Left ' : 'Right ') + name.toLowerCase(), step, frame: fr, tags: { paint, how: 'glue', onto: layer === 1 ? (side > 0 ? 'B3' : 'B4') : undefined } });
      for (const s of sh) { p.add(this.mirror(side, s.outer)); for (const h of s.holes) p.sub(this.mirror(side, h)); }
      const base = layer === 1 ? (side > 0 ? this.outerL : this.outerR) : null;
      if (base) for (const s of sh) base.engrave(this.mirror(side, [...s.outer, s.outer[0]]));
      out.push(p);
    }
    return out;
  }

  /** engraving on both outer body sides (or the structural sides), in profile coordinates */
  sideLine(pts: Poly, onStructural = false) {
    const L = onStructural || !this.outerL ? this.left : this.outerL, R = onStructural || !this.outerR ? this.right : this.outerR;
    L.engrave(pts);
    R.engrave(this.mirror(-1, pts));
  }
  /** engraving on a pair of parts made by sideLayer */
  layerLine(parts: Part[], pts: Poly) {
    parts[0]?.engrave(pts);
    parts[1]?.engrave(this.mirror(-1, pts));
  }

  /** top of the outline above s */
  topAt(s: number) {
    let best = -Infinity;
    const r = this.loop;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [x1, y1] = r[j], [x2, y2] = r[i];
      if ((x1 - s) * (x2 - s) <= 0 && x1 !== x2) best = Math.max(best, y1 + ((s - x1) * (y2 - y1)) / (x2 - x1));
    }
    return best;
  }

  // ---------- floor ----------
  private makeFloor() {
    const t = this.t, zf = this.zf, Wi = this.Wi, L = this.L;
    const band = S(rect(-50, zf - 0.2, L + 50, zf + t + 0.2));
    let s0 = -Infinity, s1 = Infinity;
    for (const q of this.feet) {
      const hit = intersectShapes(S(q), band);
      if (!hit.length) continue;
      const b = bbox(hit.map((h) => h.outer));
      if ((b.x0 + b.x1) / 2 < L / 2) s0 = Math.max(s0, b.x1 + 0.2); else s1 = Math.min(s1, b.x0 - 0.2);
    }
    const inSide = intersectShapes(offsetShapes(this.outline, -1.2), band);
    if (inSide.length) { const b = bbox(inSide.map((h) => h.outer)); s0 = Math.max(s0, b.x0); s1 = Math.min(s1, b.x1); }
    this.fs0 = s0; this.fs1 = s1;
    const fr = frame([L / 2, Wi / 2, zf], [-1, 0, 0], [0, -1, 0]);
    this.floor = this.kit.part({ code: 'F1', name: 'Floor', step: 1, frame: fr, outline: rect(s0, 0, s1, Wi), tags: { paint: 'chassis' } });
  }

  /** floor local point from s and world y */
  floorAt(s: number, y: number): Pt { return [s, this.Wi / 2 - y]; }

  private floorTabs() {
    const t = this.t, zf = this.zf, len = this.fs1 - this.fs0, Wi = this.Wi;
    const w = 8;
    const n = Math.max(2, Math.min(7, Math.round(len / 30)));
    const free = (a: number) => {
      const s = this.fs0 + a;
      if (this.notches.some((nn) => s + w / 2 > nn.s0 - 1 && s - w / 2 < nn.s1 + 1)) return false;
      return this.sideFree(rect(s - w / 2, zf, s + w / 2, zf + t), true);
    };
    const at = this.pick(len, w, n, free, 4);
    if (!at.length) this.kit.warnings.push('floor: no tab into the sides');
    const fr = at.map((a) => a / len);
    this.tabsAt(this.floor, [this.fs0, 0], [this.fs1, 0], fr, w, this.left);
    this.tabsAt(this.floor, [this.fs1, Wi], [this.fs0, Wi], fr.map((f) => 1 - f), w, this.right);
  }

  tabsAt(owner: Part, a: Pt, b: Pt, fracs: number[], w: number, target: Part) {
    if (fracs.length) this.kit.tabs(owner, a, b, fracs, w, target);
  }

  // ---------- shell ----------
  /** the shell panels (after the interior and the running gear, so the floor tabs see every notch) */
  shell() {
    const Wi = this.Wi;
    this.o.panels.forEach((def, i) => {
      const ln = this.lines[i];
      if (!ln) return;
      const { a0, a1 } = this.cuts[i];
      const pan = this.strip(def, ln, a0, a1, Wi / 2, Wi, [
        { edge: 0, target: this.left, mirror: false, free: (q) => this.sideFree(q) },
        { edge: 1, target: this.right, mirror: true, free: (q) => this.sideFree(q) },
      ]);
      this.panels.push(pan);
    });
    this.floorTabs();
    return this.panels;
  }

  /*
   * One panel along a line of the profile, spanning the car from world y = yA down to yA - width:
   * a flat plate, or a bent panel with flex cuts when the line curves. Tabs on its long edges
   * (edge 0 at yA, edge 1 at yA - width) go into the given parts, whose local coordinates are the
   * profile (or its mirror); the slots are the panel's own cross-section there.
   */
  strip(def: PanelDef, ln: Line, a0: number, a1: number, yA: number, width: number,
    joins: { edge: 0 | 1; target: Part; mirror: boolean; free: (q: Poly) => boolean }[], step = 6) {
    const t = this.t;
    const P0 = along(ln, a0, 'inner'), P1 = along(ln, a1, 'inner');
    const d = norm2(sub2(P1, P0));
    const u: Vec3 = [-d[0], 0, d[1]], n: Vec3 = [d[1], 0, d[0]];
    // local x is the arc length from the start of the line: the origin sits at a = 0
    const O = sub2(P0, mul2(d, a0));
    const fr: Frame = { o: this.w(O[0], O[1], yA), u, v: [0, -1, 0], n };
    const flat = ln.straight;
    const part = this.kit.part({ code: def.code, name: def.name, step, frame: fr, outline: rect(a0, 0, a1, width), tags: { paint: def.paint || 'body' } });
    if (!flat) {
      const mid: Vec3[] = [], nrm: Vec3[] = [], acc: number[] = [];
      ln.acc.forEach((ac, k) => {
        if (ac < a0 - 1.5 || ac > a1 + 1.5) return;
        const m = ln.mid[k], q = ln.nIn[k];
        mid.push(this.w(m[0], m[1], yA));
        nrm.push([q[0], 0, -q[1]]); // outward (-nIn) in the world: x = -s
        acc.push(ac);
      });
      part.bend = { mid, nrm, acc, v: [0, -1, 0] };
    }
    const pan: Panel = {
      part, def, a0, a1, Wi: width, flat,
      at: (a) => along(ln, a, 'outer'),
      loc: (a, y) => [a, yA - y],
      line: (pts) => part.engrave(pts.map(([a, y]): Pt => [a, yA - y])),
      ring: (a, y, r) => { const c = circle(a, yA - y, r, Math.max(16, Math.round(r * 5))); part.engrave([...c, c[0]]); },
      aAtZ: (z) => {
        let best: number | null = null, bd = Infinity;
        for (let a = a0; a <= a1; a += 0.2) { const dz = Math.abs(along(ln, a, 'outer')[1] - z); if (dz < bd) { bd = dz; best = a; } }
        return bd < 0.6 ? best : null;
      },
      aAtS: (s) => {
        let best: number | null = null, bd = Infinity;
        for (let a = a0; a <= a1; a += 0.2) { const ds = Math.abs(along(ln, a, 'outer')[0] - s); if (ds < bd) { bd = ds; best = a; } }
        return bd < 0.6 ? best : null;
      },
      surface: (a, y) => {
        const p = along(ln, a, 'outer'), q = norm2(sub2(along(ln, a + 0.5, 'outer'), along(ln, a - 0.5, 'outer')));
        return { o: this.w(p[0], p[1], y), u: [-q[0], 0, q[1]], v: [0, -1, 0], n: [q[1], 0, q[0]] };
      },
    };
    if (def.glass) for (const g of def.glass(pan)) part.sub(g);
    const len = a1 - a0;
    const w = len > 40 ? 8 : Math.max(4, Math.min(len * 0.3, 8));
    const nt = Math.max(1, Math.min(8, Math.round(len / 28)));
    const slotAt = (c: number) => footprint(ln, c - w / 2, c + w / 2, t);
    const at = joins.length ? this.pick(len, w, nt, (a) => joins.every((j) => j.free(slotAt(a0 + a))), Math.min(t + 1.5, len * 0.12)) : [];
    if (joins.length && !at.length) this.kit.warnings.push(`${def.code}: no tab`);
    const tabsA = at.map((a) => a0 + a);
    for (const c of tabsA) for (const j of joins) {
      part.add(j.edge === 0 ? rect(c - w / 2, -t, c + w / 2, 0.05) : rect(c - w / 2, width - 0.05, c + w / 2, width + t));
      const fp = slotAt(c);
      this.kit.slot(part, j.target, j.mirror ? this.mirror(-1, fp) : fp);
    }
    if (!flat) this.flex(part, ln, a0, a1, width, tabsA.map((c) => [c - w / 2 - 1.6, c + w / 2 + 1.6] as [number, number]));
    def.detail?.(pan);
    return pan;
  }

  /*
   * A mudguard over a wheel, outside the body: a bent panel along `path` (profile, its outer
   * face), from the outer body side out to `width`, its inner edge tabbed into the outer body side.
   */
  mudguard(path: Pt[], { width, code, name = 'Mudguard', paint = 'body' as Paint, step = 9, detail }: { width: number; code: string; name?: string; paint?: Paint; step?: number; detail?: (p: Panel) => void }) {
    const t = this.t, W = this.W;
    const ln = lineOf(path, t);
    const len = ln.acc[ln.acc.length - 1];
    const out: Panel[] = [];
    const outerFree = (q: Poly) => {
      const g = offsetShapes(S(q), MARGIN);
      return shapesArea(diffShapes(g, this.outerShape)) < 0.01;
    };
    for (const side of [1, -1] as const) {
      const target = side > 0 ? this.outerL! : this.outerR!;
      const yA = side > 0 ? W / 2 + t + width : -(W / 2 + t);
      const def: PanelDef = { path, code: side > 0 ? code : code.replace(/(\d+)$/, (m) => String(+m + 1)), name: (side > 0 ? 'Left ' : 'Right ') + name.toLowerCase(), paint, detail };
      out.push(this.strip(def, ln, 0, len, yA, width, [{ edge: side > 0 ? 1 : 0, target, mirror: side < 0, free: outerFree }], step));
    }
    return out;
  }

  /*
   * A plate glued flat on a flat panel's outer face (a grille, a badge, a number plate): outline and
   * holes in the panel's (a, y) coordinates; its outline is engraved on the panel to place it.
   */
  plaque(pan: Panel, outline: [number, number][], { holes = [], code, name, paint = 'trim' as Paint, step = 9, lines = [] }: { holes?: [number, number][][]; code: string; name: string; paint?: Paint; step?: number; lines?: [number, number][][] }) {
    const F = pan.part.frame, t = this.t;
    const fr: Frame = { o: madd(F.o, [F.n, t]), u: F.u, v: F.v, n: F.n };
    const L = (p: [number, number][]): Poly => p.map(([a, y]) => pan.loc(a, y));
    const q = this.kit.part({ code, name, step, frame: fr, outline: L(outline), tags: { paint } });
    for (const h of holes) q.sub(L(h));
    for (const l of lines) q.engrave(L(l));
    pan.part.engrave([...L(outline), L(outline)[0]]);
    return q;
  }

  /*
   * Flex cuts: rows of slits straight across the panel, staggered, closer together where the panel
   * bends tighter. None near the ends of the panel or round a tab.
   */
  private flex(part: Part, ln: Line, a0: number, a1: number, Wi: number, keep: [number, number][]) {
    const radius = (a: number) => {
      const p0 = along(ln, a - 1.5, 'mid'), p1 = along(ln, a, 'mid'), p2 = along(ln, a + 1.5, 'mid');
      const d0 = norm2(sub2(p1, p0)), d1 = norm2(sub2(p2, p1));
      const ang = Math.acos(Math.max(-1, Math.min(1, d0[0] * d1[0] + d0[1] * d1[1])));
      return ang < 1e-4 ? Infinity : 1.5 / ang;
    };
    const Ls = 14, g = 2.6;
    let row = 0;
    for (let a = a0 + 3; a < a1 - 3;) {
      const R = Math.min(radius(a), radius(a - 2), radius(a + 2));
      if (R > 900 || keep.some(([k0, k1]) => a > k0 && a < k1)) { a += 0.5; continue; }
      const off = row % 2 ? (Ls + g) / 2 : 0;
      for (let b = off - (Ls + g); b < Wi + 1; b += Ls + g) {
        const y0 = Math.max(-0.5, b), y1 = Math.min(Wi + 0.5, b + Ls);
        if (y1 - y0 > 1.5) part.slits.push([[a, y0], [a, y1]]);
      }
      row++;
      a += Math.max(1.4, Math.min(4.5, R / 12));
    }
  }

  panel(code: string) { return this.panels.find((p) => p.part.code === code)!; }

  /** lowest inner face of the shell over [s0, s1], above the floor (for what stands under it) */
  innerTop(s0: number, s1: number) {
    let z = Infinity;
    for (const q of this.feet) {
      const hit = intersectShapes(S(q), S(rect(s0, this.zf + this.t + 4, s1, 1e3)));
      for (const h of hit) for (const p of h.outer) z = Math.min(z, p[1]);
    }
    return z;
  }

  // ---------- inside ----------
  /*
   * A cross wall standing on the floor at s (its middle), tabbed into the floor and both sides.
   * top: a height, or the top edge over y (world y, any order).
   */
  bulkhead({ s, top, code, name, step = 3, face = 'back', paint = 'inside', holes = [], sideTabs = true }: {
    s: number; top: number | Pt[]; code: string; name: string; step?: number; face?: 'front' | 'back'; paint?: Paint; holes?: Poly[]; sideTabs?: boolean;
  }) {
    const t = this.t, Wi = this.Wi, zf = this.zf, z0 = zf + t;
    const xb = this.L / 2 - s;
    const fr = face === 'front' ? frame([xb - t / 2, -Wi / 2, 0], [0, 1, 0], [0, 0, 1]) : frame([xb + t / 2, Wi / 2, 0], [0, -1, 0], [0, 0, 1]);
    const ly = (y: number) => (face === 'front' ? y + Wi / 2 : Wi / 2 - y);
    let outline: Poly;
    if (typeof top === 'number' && !Number.isFinite(top)) { this.kit.warnings.push(`${code}: nothing above to fit under`); top = z0 + 8; }
    if (typeof top === 'number') outline = rect(0, z0, Wi, top);
    else {
      const edge = top.map(([y, z]): Pt => [Math.min(Wi, Math.max(0, ly(y))), z]).sort((a, b) => a[0] - b[0]);
      if (edge[0][0] > 0) edge.unshift([0, edge[0][1]]);
      if (edge[edge.length - 1][0] < Wi) edge.push([Wi, edge[edge.length - 1][1]]);
      outline = [[0, z0], [Wi, z0], ...edge.reverse()];
    }
    const p = this.kit.part({ code, name, step, frame: fr, outline, tags: { paint } });
    for (const h of holes) p.sub(h.map(([y, z]): Pt => [ly(y), z]));
    // clear of the wheels where they reach in past the sides
    const yW = this.W / 2 - t - BEARER_GAP + RUN - 0.5;
    for (const a of this.o.axles) {
      const ra = a.r + 0.8, ds = Math.abs(s - a.s) - t / 2;
      if (a.open || ds >= ra) continue;
      const h = Math.sqrt(ra * ra - Math.max(0, ds) ** 2), cut = Wi / 2 - yW;
      if (cut <= 0) continue;
      p.sub(rect(-1, a.r - h, cut, a.r + h));
      p.sub(rect(Wi - cut, a.r - h, Wi + 1, a.r + h));
    }
    const endZ = (x: number) => Math.min(...outline.filter((q) => Math.abs(q[0] - x) < 1e-6 && q[1] > z0 + 1e-6).map((q) => q[1]));
    const hgt = Math.min(endZ(0), endZ(Wi)) - z0;
    this.kit.tabs(p, [0, z0], [Wi, z0], Wi > 50 ? [0.2, 0.8] : [0.5], Math.min(3 * t, Wi * 0.18), this.floor);
    if (sideTabs && hgt > 6) {
      const sw = Math.min(2.6 * t, hgt * 0.4);
      const free = (a: number) => this.sideFree(rect(s - t / 2, z0 + a - sw / 2, s + t / 2, z0 + a + sw / 2), true);
      const fr0 = this.pick(hgt, sw, hgt > 34 ? 2 : 1, free, 1.5).map((a) => a / hgt);
      const [ta, tb] = face === 'front' ? [this.right, this.left] : [this.left, this.right];
      this.tabsAt(p, [0, z0], [0, z0 + hgt], fr0, sw, ta);
      this.tabsAt(p, [Wi, z0], [Wi, z0 + hgt], fr0, sw, tb);
    }
    return {
      part: p,
      ly,
      line: (pts: Pt[]) => p.engrave(pts.map(([y, z]): Pt => [ly(y), z])),
      ring: (y: number, z: number, r: number) => { const c = circle(ly(y), z, r, Math.max(16, Math.round(r * 5))); p.engrave([...c, c[0]]); },
    };
  }

  /*
   * Dashboard at s (its middle): a cross wall under the windscreen, dials engraved, and the steering
   * wheel on a square column through it on the driver's side (world y = yd).
   */
  dashboard({ s, top, yd, code = 'P1', wheelR, column, detail = true }: { s: number; top: number; yd: number; code?: string; wheelR: number; column: number; detail?: boolean }) {
    const t = this.t, Wi = this.Wi, zf = this.zf, sq = gripHole(t), L = this.L;
    const zc = zf + t + (top - zf - t) * 0.6;
    const hw = Math.min(wheelR * 1.3, Wi * 0.26);
    const edge: Pt[] = [[Wi / 2, top - 3], [yd + hw + 2.5, top - 3], [yd + hw, top], [yd - hw, top], [yd - hw - 2.5, top - 3], [-Wi / 2, top - 3]];
    const d = this.bulkhead({ s, top: edge, code, name: 'Dashboard', face: 'back' });
    d.part.sub(rect(d.ly(yd) - sq / 2, zc - sq / 2, d.ly(yd) + sq / 2, zc + sq / 2));
    if (detail) {
      for (const k of [-1, 1]) { d.ring(yd + k * hw * 0.48, top - 6.5, 3.2); d.ring(yd + k * hw * 0.48, top - 6.5, 2.2); d.line([[yd + k * hw * 0.48, top - 6.5], [yd + k * hw * 0.48 + 1.5, top - 5.2]]); }
      const y0 = yd > 0 ? -Wi * 0.08 : Wi * 0.08, y1 = yd > 0 ? -Wi * 0.36 : Wi * 0.36;
      d.line([[y0, top - 8], [y1, top - 8], [y1, top - 13], [y0, top - 13], [y0, top - 8]]);
      d.line([[y0, top - 5.5], [y1, top - 5.5]]);
    }
    // column: a square stick from the dashboard back to the wheel
    const xs = L / 2 - s, Lc = column + t / 2;
    this.kit.part({ code: 'X5', name: 'Steering column', step: 4, frame: frame([xs + t / 2 - 0.2, yd - t / 2, zc - t / 2], [-1, 0, 0], [0, 0, 1]), outline: rect(0, 0, Lc, t), tags: { paint: 'chassis', fit: 'peg' } });
    // the wheel: a rim with three spokes, pressed on the column's end
    const xw = xs + t / 2 - 0.2 - Lc;
    const wp = this.kit.part({ code: 'D1', name: 'Steering wheel', step: 4, frame: frame([xw + t, yd, zc], [0, -1, 0], [0, 0, 1]), outline: circle(0, 0, wheelR, 48), tags: { paint: 'inside', fit: 'peg' } });
    wp.sub(rect(-sq / 2, -sq / 2, sq / 2, sq / 2));
    const hub = sq * 0.71 + 2.2;
    for (let i = 0; i < 3; i++) {
      const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / 3, a1 = a0 + (2 * Math.PI) / 3;
      const pk = pocket(hub, wheelR - 1.7, a0, a1, 1.8);
      if (pk) wp.sub(pk);
    }
    return d;
  }

  /*
   * A seat (or a bench): two seat sides standing on the floor, the cushion and the raked backrest
   * between them, all tabbed. sf..sb along the car (front of the cushion, foot of the backrest),
   * centre y, width w, cushion top zc, backrest top zt.
   */
  seat({ sf, sb, y, w, zc, zt, rake = 0.24, code, step = 3, bench = false }: { sf: number; sb: number; y: number; w: number; zc: number; zt: number; rake?: number; code: string; step?: number; bench?: boolean }) {
    const t = this.t, zf = this.zf, z0 = zf + t, L = this.L;
    const depth = sb - sf, hb = zt - zc, k1 = Math.sqrt(1 + rake * rake);
    const bs = sb + t * 0.2;
    const rearB = (z: number) => bs + (z - zc) * rake + 2.2;
    const frontB = (z: number) => bs + (z - zc) * rake - t * k1 - 2.2;
    const prof: Pt[] = [
      [sf + 1, z0], [rearB(z0), z0], [rearB(zt), zt - 2], [rearB(zt) - 2.5, zt + 0.5], [frontB(zt) + 1.5, zt + 0.5], [frontB(zt), zt - 1.5],
      [frontB(zc + 4), zc + 4], [sf + depth * 0.35, zc + 1.6], [sf + 1.2, zc + 2.6], [sf, zc + 1.4], [sf, z0 + 1.5],
    ];
    const sides = ([1, -1] as const).map((k) => {
      const yy = y + k * (w / 2 - t);
      const fr = k > 0 ? frame([L / 2, yy, 0], [-1, 0, 0], [0, 0, 1]) : frame([-L / 2, yy, 0], [1, 0, 0], [0, 0, 1]);
      const p = this.kit.part({ code, name: bench ? 'Bench side' : 'Seat side', step, frame: fr, outline: this.mirror(k, prof), tags: { paint: 'inside' } });
      const e0 = this.sideLocal(k, [sf + 1, z0]), e1 = this.sideLocal(k, [rearB(z0), z0]);
      const tw = Math.min(3 * t, depth * 0.2), len = rearB(z0) - sf - 1;
      const yIn = yy, yOut = yy + k * t;
      const free = (a: number) => !this.floorBusy.some((q) => sf + 1 + a + tw / 2 > q.s0 - 1.5 && sf + 1 + a - tw / 2 < q.s1 + 1.5 && Math.max(yIn, yOut) > q.y0 - 1.5 && Math.min(yIn, yOut) < q.y1 + 1.5);
      const at = this.pick(len, tw, 2, free, 1.5);
      this.kit.tabs(p, e0, e1, at.map((a) => a / len), tw, this.floor);
      return p;
    });
    const wIn = w - 2 * t;
    const cush = this.kit.part({ code: code.replace(/\d+$/, (m) => String(+m + 1)), name: bench ? 'Bench cushion' : 'Seat cushion', step, frame: frame([L / 2 - sb, y - wIn / 2, zc - t], [1, 0, 0], [0, 1, 0]), outline: rect(0, 0, depth - 0.5, wIn), tags: { paint: 'inside' } });
    const cw = Math.min(2.6 * t, depth * 0.3);
    this.kit.tabs(cush, [depth * 0.15, 0], [depth * 0.85, 0], [0.5], cw, sides[1]);
    this.kit.tabs(cush, [depth * 0.85, wIn], [depth * 0.15, wIn], [0.5], cw, sides[0]);
    const bl = hb * k1 - 1;
    const ang = Math.atan(rake);
    const u: Vec3 = [0, 1, 0], v: Vec3 = [-Math.sin(ang), 0, Math.cos(ang)];
    const back = this.kit.part({ code: code.replace(/\d+$/, (m) => String(+m + 2)), name: bench ? 'Bench back' : 'Seat back', step, frame: { o: [L / 2 - bs, y - wIn / 2, zc], u, v, n: cross3(u, v) }, outline: rect(0, 0, wIn, bl), tags: { paint: 'inside' } });
    const bw = Math.min(2.6 * t, bl * 0.3);
    this.kit.tabs(back, [0, bl * 0.25], [0, bl * 0.75], [0.5], bw, sides[1]);
    this.kit.tabs(back, [wIn, bl * 0.75], [wIn, bl * 0.25], [0.5], bw, sides[0]);
    for (const f of bench ? [0.25, 0.5, 0.75] : [0.33, 0.67]) back.engrave([[wIn * f, 3], [wIn * f, bl - 3]]);
    for (const f of bench ? [0.25, 0.5, 0.75] : [0.33, 0.67]) cush.engrave([[3, wIn * f], [depth - 3.5, wIn * f]]);
    return { sides, cush, back };
  }

  // ---------- running gear ----------
  running() {
    const t = this.t, W = this.W, Wi = this.Wi, zf = this.zf, L = this.L;
    const hole = bearingR(t), sq = gripHole(t);
    const codes = new Map<string, string>();
    let wheelN = 0, frameN = 0;
    for (const a of this.o.axles) {
      const za = a.r, xa = L / 2 - a.s;
      const spin = { o: [xa, 0, za] as Vec3, axis: [0, 1, 0] as Vec3, r: a.r };
      let yWheel: number;
      if (!a.open) {
        const yb0 = W / 2 - 2 * t - BEARER_GAP;
        yWheel = yb0 + t + RUN;
        const dz = zf - za;
        const hw = dz < a.r ? Math.sqrt(a.r * a.r - dz * dz) : 0;
        if (hw > 0) {
          const s0 = a.s - hw - 0.8, s1 = a.s + hw + 0.8, y = yWheel - 0.5;
          this.notches.push({ s0, s1 });
          this.floor.sub(rect(s0, -5, s1, Wi / 2 - y));
          this.floor.sub(rect(s0, Wi / 2 + y, s1, Wi + 5));
        }
        // the floor is notched over the wheel: both bearer tabs sit on the side towards the middle
        // of the car, the bearer reaches only just past the bearing hole on the outer side
        const tw = 5;
        const dir = a.s < L / 2 ? 1 : -1;
        const tab1 = Math.max(hw + 0.8 + 1.2 + tw / 2, bearingR(t) + 2.5 + tw / 2);
        const tab2 = tab1 + tw + 3.5;
        const inner = tab2 + tw / 2 + 1.8, outer = hole + 3.2;
        const zb = za - hole - 2.6;
        const dB = t / 2 + hole + 1.6;
        const sBr = a.s + dir * dB;
        const key = `${inner.toFixed(2)}|${(zf - za).toFixed(2)}|${dir}`;
        if (!codes.has('A' + key)) codes.set('A' + key, `A${++frameN}`);
        const code = codes.get('A' + key)!, rcode = code.replace('A', 'R');
        const sLo = dir > 0 ? a.s - outer : a.s - inner, sHi = dir > 0 ? a.s + inner : a.s + outer;
        const bearers = ([1, -1] as const).map((side) => {
          const fr = side > 0 ? frame([L / 2, yb0, 0], [-1, 0, 0], [0, 0, 1]) : frame([-L / 2, -yb0, 0], [1, 0, 0], [0, 0, 1]);
          const m = (s: number) => (side > 0 ? s : L - s);
          const x0 = Math.min(m(sLo), m(sHi)), x1 = Math.max(m(sLo), m(sHi));
          const p = this.kit.part({ code, name: 'Axle bearer', step: 2, frame: fr, outline: rect(x0, zb, x1, zf), tags: { paint: 'chassis', how: 'frame' } });
          p.sub(circle(m(a.s), za, hole, 40));
          const f = (s: number) => (m(s) - x0) / (x1 - x0);
          this.kit.tabs(p, [x0, zf], [x1, zf], [f(a.s + dir * tab1), f(a.s + dir * tab2)].sort((u, v) => u - v), tw, this.floor);
          for (const c of [tab1, tab2]) this.floorBusy.push({ s0: a.s + dir * c - tw / 2, s1: a.s + dir * c + tw / 2, y0: side * yb0 - (side < 0 ? t : 0), y1: side * yb0 + (side > 0 ? t : 0) });
          return p;
        });
        const xbr = L / 2 - sBr;
        const br = this.kit.part({ code: rcode, name: 'Axle bridge', step: 2, frame: frame([xbr - t / 2, -yb0, 0], [0, 1, 0], [0, 0, 1]), outline: rect(0, zb, 2 * yb0, zf), tags: { paint: 'chassis', how: 'frame' } });
        this.kit.tabs(br, [0, zf], [2 * yb0, zf], 2 * yb0 > 40 ? [0.25, 0.75] : [0.5], Math.min(3 * t, yb0 * 0.3), this.floor);
        this.floorBusy.push({ s0: sBr - t / 2, s1: sBr + t / 2, y0: -yb0, y1: yb0 });
        const sw = Math.min(2.4 * t, (zf - zb) * 0.5);
        this.kit.tabs(br, [0, zb], [0, zf], [0.5], sw, bearers[1]);
        this.kit.tabs(br, [2 * yb0, zb], [2 * yb0, zf], [0.5], sw, bearers[0]);
      } else {
        // the outer body side covers the structural side: spacers from its face out to the wheel
        yWheel = W / 2 + t + RUN + (a.spacers ?? 0) * t;
      }
      const capR = a.cap === undefined ? 0.55 : a.cap;
      const layers = capR > 0 ? 3 : 2;
      const yOut = yWheel + layers * t;
      const La = 2 * (yOut - 0.3);
      this.kit.part({ code: 'X1', name: 'Axle', step: 10, frame: frame([xa - t / 2, -La / 2, za - t / 2], [0, 1, 0], [0, 0, 1]), outline: rect(0, 0, La, t), tags: { paint: 'chassis', spin, fit: 'axle' } });
      const rk = a.r.toFixed(2) + a.style + capR;
      if (!codes.has('W' + rk)) { for (const c of ['W', 'T', 'V']) codes.set(c + rk, `W${++wheelN}`); if (capR > 0) codes.set('C' + rk, `W${++wheelN}`); }
      const art = wheelArt(a.style, a.r, sq, capR);
      for (const side of [1, -1] as const) {
        const list: [string, string, 'back' | 'tyre' | 'rim' | 'cap' | 'spacer', number][] = [
          [codes.get('W' + rk)!, 'Tyre back', 'back', yWheel], [codes.get('T' + rk)!, 'Tyre ring', 'tyre', yWheel + t], [codes.get('V' + rk)!, 'Wheel rim', 'rim', yWheel + t],
        ];
        if (capR > 0) list.push([codes.get('C' + rk)!, 'Hubcap', 'cap', yWheel + 2 * t]);
        if (a.open) for (let k = 0; k < (a.spacers ?? 0); k++) if (!(a.upright && k === a.upright)) list.unshift(['H1', 'Hub spacer', 'spacer', W / 2 + t + RUN + k * t]);
        for (const [code, name, kind, y0] of list) {
          const fr = side > 0 ? frame([xa, y0, za], [-1, 0, 0], [0, 0, 1]) : frame([xa, -y0, za], [1, 0, 0], [0, 0, 1]);
          const shp = kind === 'spacer' && a.hub ? { cut: [circle(0, 0, a.hub, 32)], holes: [rect(-sq / 2, -sq / 2, sq / 2, sq / 2)], lines: [] } : art[kind];
          const p = this.kit.part({ code, name, step: 11, frame: fr, outline: shp.cut[0], tags: { paint: kind === 'back' || kind === 'tyre' ? 'tyre' : kind === 'spacer' ? 'chassis' : 'trim', spin, fit: kind === 'tyre' ? undefined : 'wheel' } });
          for (const h of shp.holes) p.sub(h);
          for (const l of shp.lines) p.engrave(l);
        }
        this.wheels.push({ s: a.s, r: a.r, za, y0: yWheel, y1: yOut });
      }
    }
  }

  // ---------- small parts ----------
  /** a square peg (t x t) of length len along u, centred on the frame's origin line */
  peg(o: Vec3, u: Vec3, v: Vec3, len: number, step: number, code = 'X9', name = 'Lamp peg') {
    const t = this.t, n = cross3(u, v);
    return this.kit.part({ code, name, step, frame: { o: madd(o, [v, -t / 2], [n, -t / 2]), u, v, n }, outline: rect(0, 0, len, t), tags: { paint: 'chassis', fit: 'peg' } });
  }

  /*
   * A lamp on a panel: a base disc, a bezel ring and a lens, stacked on the panel's surface at (a,
   * y), held by a square peg through the panel and the base disc.
   */
  lamp(pan: Panel, a: number, y: number, r: number, { code, name = 'Headlamp', lens = 'lamp' as Paint, bezel = 'trim' as Paint, step = 9, rings = 1 }: { code: string; name?: string; lens?: Paint; bezel?: Paint; step?: number; rings?: number }) {
    const t = this.t, sq = gripHole(t);
    const F = pan.surface(a, y);
    if (r < sq * 0.71 + 1.3) {
      // too small for a peg: a lens glued on its engraved outline
      const one = this.kit.part({ code, name: name + ' lens', step, frame: F, outline: circle(0, 0, r, 32), tags: { paint: lens } });
      void one;
      pan.ring(a, y, r);
      return { base: one, ring: one, lens: one };
    }
    pan.part.sub(rect(a - sq / 2, this.Wi / 2 - y - sq / 2, a + sq / 2, this.Wi / 2 - y + sq / 2));
    return this.lampAt(F, r, { code, name, lens, bezel, step, rings });
  }
  /** the same lamp on any surface frame (o on the surface, n out); the caller cuts the grip hole */
  lampAt(F: Frame, r: number, { code, name = 'Headlamp', lens = 'lamp' as Paint, bezel = 'trim' as Paint, step = 9, rings = 1 }: { code: string; name?: string; lens?: Paint; bezel?: Paint; step?: number; rings?: number }) {
    const t = this.t, sq = gripHole(t);
    const at = (k: number): Frame => ({ o: madd(F.o, [F.n, k * t]), u: F.u, v: F.v, n: F.n });
    if (r < 3.2) {
      // a small lamp is one lens disc on its peg
      const one = this.kit.part({ code, name: name + ' lens', step, frame: at(0), outline: circle(0, 0, r, 36), tags: { paint: lens, fit: 'peg' } });
      one.sub(rect(-sq / 2, -sq / 2, sq / 2, sq / 2));
      const c = circle(0, 0, r - 0.5, 32); one.engrave([...c, c[0]]);
      this.peg(madd(F.o, [F.n, -t]), F.n, F.u, 2 * t - 0.2, step);
      return { base: one, ring: one, lens: one };
    }
    const bez = Math.max(1.3, r * 0.18);
    const base = this.kit.part({ code, name: name + ' base', step, frame: at(0), outline: circle(0, 0, r, 48), tags: { paint: bezel, fit: 'peg' } });
    base.sub(rect(-sq / 2, -sq / 2, sq / 2, sq / 2));
    const next = (k: number) => code.replace(/\d+$/, (m) => String(+m + k));
    const ring = this.kit.part({ code: next(1), name: name + ' bezel', step, frame: at(1), outline: circle(0, 0, r, 48), tags: { paint: bezel } });
    ring.sub(circle(0, 0, r - bez, 48));
    const lr = r - bez - 0.15;
    const lensP = this.kit.part({ code: next(2), name: name + ' lens', step, frame: at(1), outline: circle(0, 0, lr, 48), tags: { paint: lens } });
    for (let k = 1; k <= rings; k++) { const c = circle(0, 0, (lr * k) / (rings + 1), 32); lensP.engrave([...c, c[0]]); }
    lensP.engrave([[-lr * 0.55, 0], [lr * 0.55, 0]]);
    this.peg(madd(F.o, [F.n, -t]), F.n, F.u, 2 * t - 0.2, step);
    return { base, ring, lens: lensP };
  }

  /*
   * A bumper bar at height z (its underside), `depth` out from the end panel, `over` beyond the
   * body, tabbed into the panel; overriders standing on it.
   */
  bumper(end: 'front' | 'rear', { z, depth, over = 2, code, round = 3, paint = 'trim' as Paint, riders = 0, riderH = 8 }: { z: number; depth: number; over?: number; code: string; round?: number; paint?: Paint; riders?: number; riderH?: number }) {
    const t = this.t, Wi = this.Wi, W = this.W, L = this.L;
    let best: { pan: Panel; s: number } | null = null;
    for (const pan of this.panels) {
      if (!pan.flat) continue;
      const a = pan.aAtZ(z + t / 2);
      if (a === null) continue;
      const s = pan.at(a)[0];
      if (end === 'front' ? s > L / 2 : s < L / 2) continue;
      if (!best || (end === 'front' ? s < best.s : s > best.s)) best = { pan, s };
    }
    if (!best) { this.kit.warnings.push(`bumper ${end}: no flat panel at its height`); return null; }
    const { pan } = best;
    const sA = pan.at(pan.aAtZ(z) ?? pan.aAtZ(z + t / 2)!)[0], sB = pan.at(pan.aAtZ(z + t) ?? pan.aAtZ(z + t / 2)!)[0];
    const sEdge = end === 'front' ? Math.min(sA, sB) : Math.max(sA, sB);
    // the sides reach to the outline: past them the bar is wider than the body
    const band = intersectShapes(solid([this.loop]), S(rect(-50, z - 0.1, L + 50, z + t + 0.1)));
    const bb = band.length ? bbox(band.map((b) => b.outer)) : { x0: sEdge, x1: sEdge };
    const sSide = end === 'front' ? bb.x0 - 0.3 : bb.x1 + 0.3;
    const sgn = end === 'front' ? -1 : 1;
    const yo = W / 2 + t + over, yi = Wi / 2 - 0.05;
    const far = sEdge + sgn * depth;
    const r = Math.min(round, depth * 0.45);
    const plan: Pt[] = sgn * (sSide - sEdge) < depth - 1.2
      ? [[sEdge, -yi], [sEdge, yi], [sSide, yi], [sSide, yo - r], [far - sgn * r, yo], [far, yo - r], [far, -yo + r], [far - sgn * r, -yo], [sSide, -yo + r], [sSide, -yi]]
      : [[sEdge, -yi], [sEdge, yi], [far - sgn * r, yi], [far, yi - r], [far, -yi + r], [far - sgn * r, -yi]];
    const p = this.kit.part({ code, name: end === 'front' ? 'Front bumper' : 'Rear bumper', step: 12, frame: frame([L / 2, Wi / 2, z], [-1, 0, 0], [0, -1, 0]), outline: plan.map(([s, y]): Pt => [s, Wi / 2 - y]), tags: { paint } });
    const tw = Math.min(3 * t, Wi * 0.14);
    const A: Pt = [sEdge, Wi / 2 + yi], B: Pt = [sEdge, Wi / 2 - yi];
    this.kit.tabs(p, end === 'front' ? B : A, end === 'front' ? A : B, [0.22, 0.78], tw, pan.part);
    // overriders: upright plates standing on the bar, clear of the end panel all the way up
    const rid: Part[] = [];
    const up = intersectShapes(solid([this.loop]), S(rect(-50, z + t, L + 50, z + t + riderH + 0.5)));
    const ub = up.length ? bbox(up.map((u) => u.outer)) : null;
    const sIn = ub ? (end === 'front' ? Math.min(sEdge, ub.x0) : Math.max(sEdge, ub.x1)) : sEdge;
    const near = sIn + sgn * 0.4, wR = Math.abs(far - near) - 0.3;
    for (let i = 0; i < riders && wR > 2; i++) {
      const y = riders === 1 ? 0 : (i - (riders - 1) / 2) * ((Wi * 0.5) / (riders - 1));
      const sMid = (near + far) / 2;
      // local x = world x - (L/2 - sMid): +x is forwards
      const prof: Poly = [[-wR / 2, 0], [wR / 2, 0], [wR / 2, riderH * 0.6], [wR / 2 - 0.8, riderH], [-wR / 2 + 0.8, riderH], [-wR / 2, riderH * 0.6]];
      const q = this.kit.part({ code: code.replace(/\d+$/, (m) => String(+m + 2)), name: 'Overrider', step: 12, frame: frame([L / 2 - sMid, y + t / 2, z + t], [1, 0, 0], [0, 0, 1]), outline: prof, tags: { paint } });
      this.kit.tabs(q, [-wR / 2 + 0.3, 0], [wR / 2 - 0.3, 0], [0.5], Math.min(wR * 0.5, 2.5), p);
      rid.push(q);
    }
    return { bar: p, riders: rid };
  }

  /*
   * A part standing out from the outer body side (a mirror arm, a door handle): an upright plate
   * across the car at s, local x outwards from the body side, local y = z; a tab into the body side.
   */
  sidePost(side: 1 | -1, { s, prof, code, name, paint = 'trim' as Paint, step = 12, layer = 1 }: { s: number; prof: Poly; code: string; name: string; paint?: Paint; step?: number; layer?: number }) {
    const t = this.t, L = this.L, W = this.W;
    const yFace = W / 2 + layer * t;
    const fr = side > 0 ? frame([L / 2 - s - t / 2, yFace, 0], [0, 1, 0], [0, 0, 1]) : frame([L / 2 - s + t / 2, -yFace, 0], [0, -1, 0], [0, 0, 1]);
    const p = this.kit.part({ code, name, step, frame: fr, outline: prof, tags: { paint } });
    const target = side > 0 ? this.outerL : this.outerR;
    const zs = prof.filter((q) => Math.abs(q[0]) < 1e-6).map((q) => q[1]);
    if (target && zs.length >= 2) {
      const lo = Math.min(...zs), hi = Math.max(...zs);
      this.kit.tabs(p, [0, lo], [0, hi], [0.5], Math.min(hi - lo - 1.5, 4), target);
    }
    return p;
  }

  inside(s: number, z: number) { return insideShapes(this.outline, s, z); }
}

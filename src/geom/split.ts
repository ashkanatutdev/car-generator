/*
 * Split parts that do not fit the sheet. A part is cut by straight lines into pieces that fit;
 * every place where a cut crosses material gets a puzzle knob, positioned away from slots.
 * Pieces keep the frame of the part, so the 3D view shows them assembled.
 */
import ClipperLib from 'clipper-lib';
import { solid, offsetShapes, intersectShapes, unionShapes, diffShapes, bbox, shapesArea, circle, rect } from './poly';
import type { PartIR, Poly, Pt, Shape } from '../types';

interface Knob { poly: Poly[]; reach: number; r: number; dir: number }
interface Cut { c: number; knobs: Knob[]; bad: number }

const S = 10000;

// clip open polylines to shapes
function clipLines(lines: Poly[], shapes: Shape[]): Poly[] {
  if (!lines.length) return [];
  const c = new ClipperLib.Clipper();
  for (const l of lines) c.AddPath(l.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) })), ClipperLib.PolyType.ptSubject, false);
  for (const sh of shapes) for (const ring of [sh.outer, ...sh.holes])
    c.AddPath(ring.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) })), ClipperLib.PolyType.ptClip, true);
  const tree = new ClipperLib.PolyTree();
  c.Execute(ClipperLib.ClipType.ctIntersection, tree, ClipperLib.PolyFillType.pftEvenOdd, ClipperLib.PolyFillType.pftEvenOdd);
  return ClipperLib.Clipper.OpenPathsFromPolyTree(tree).map((p) => p.map((q): Pt => [q.X / S, q.Y / S])).filter((p) => p.length > 1);
}


const swap = (pts: Poly) => pts.map(([x, y]): Pt => [y, x]);
const swapShapes = (shapes: Shape[]): Shape[] => shapes.map((s) => ({ outer: swap(s.outer).reverse(), holes: s.holes.map((h) => swap(h).reverse()) }));

// material intervals along the vertical line x = c
function crossings(shapes: Shape[], c: number) {
  const ys: number[] = [];
  for (const sh of shapes) for (const ring of [sh.outer, ...sh.holes])
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[j], [x2, y2] = ring[i];
      if (x1 > c !== x2 > c) ys.push(y1 + ((c - x1) * (y2 - y1)) / (x2 - x1));
    }
  ys.sort((a, b) => a - b);
  const out: Pt[] = [];
  for (let i = 0; i + 1 < ys.length; i += 2) out.push([ys[i], ys[i + 1]]);
  return out;
}

// knob pointing +x from the line x = c, centred at y
function knob(c: number, y: number, t: number, dir: number): Knob {
  const r = Math.max(1.1 * t, 2.6), nw = r * 1.05, d = r * 0.7;
  const head = circle(c + dir * (d + r * 0.85), y, r, 32);
  const neck = dir > 0 ? rect(c - 0.3, y - nw / 2, c + d + r * 0.4, y + nw / 2) : rect(c - d - r * 0.4, y - nw / 2, c + 0.3, y + nw / 2);
  return { poly: [neck, head], reach: d + r * 1.85, r, dir };
}

// try one cut position: returns knob list or null if the line is unusable
function planCut(shapes: Shape[], c: number, t: number): { knobs: Knob[]; bad: number } | null {
  const ivs = crossings(shapes, c);
  if (!ivs.length) return null;
  const knobs: Knob[] = [];
  let bad = 0;
  ivs.forEach(([y0, y1], i) => {
    const len = y1 - y0;
    const k = knob(c, 0, t, 1);
    const need = 2 * k.r + 2.5 * t;
    if (len < need) { bad += 1; return; }
    // as many knobs as the interval allows, one per 80 mm
    const n = Math.max(1, Math.min(3, Math.floor(len / 80)));
    for (let j = 0; j < n; j++) {
      const y = y0 + (len * (j + 0.5)) / n;
      const dir = (i + j) % 2 ? -1 : 1;
      const kk = knob(c, y, t, dir);
      // the knob and a margin around it must be solid material on both sides of the line
      const probe = [rect(c - kk.reach - t, y - kk.r - t, c + kk.reach + t, y + kk.r + t)];
      const inter = intersectShapes(shapes, solid(probe));
      const full = shapesArea(solid(probe));
      if (Math.abs(shapesArea(inter) - full) > full * 0.002) { bad += 1; return; }
      knobs.push(kk);
    }
  });
  return { knobs, bad };
}

function splitAlongX(shapes: Shape[], cuts: Cut[]) {
  const big = 1e5, pieces: Shape[][] = [];
  let rest = shapes;
  for (const { c, knobs } of cuts) {
    const L = intersectShapes(rest, solid([rect(-big, -big, c, big)]));
    const R = intersectShapes(rest, solid([rect(c, -big, big, big)]));
    const pos = solid(knobs.filter((k) => k.dir > 0).flatMap((k) => k.poly));
    const neg = solid(knobs.filter((k) => k.dir < 0).flatMap((k) => k.poly));
    // knobs pointing +x grow out of the left piece into the right one, and the other way round
    pieces.push(diffShapes(unionShapes(L, pos), neg));
    rest = diffShapes(unionShapes(R, neg), pos);
  }
  pieces.push(rest);
  return pieces;
}

function splitOnce(shapes: Shape[], axis: 'x' | 'y', n: number, t: number) {
  let sh = axis === 'x' ? shapes : swapShapes(shapes);
  const bb = bbox(sh.map((s) => s.outer));
  const step = bb.w / n;
  const cuts: Cut[] = [];
  for (let i = 1; i < n; i++) {
    const ideal = bb.x0 + step * i;
    let best: Cut | null = null;
    for (let d = 0; d <= step * 0.18 && !(best && best.bad === 0); d += 0.5) for (const s of d ? [1, -1] : [1]) {
      const plan = planCut(sh, ideal + s * d, t);
      if (plan && (!best || plan.bad < best.bad)) best = { c: ideal + s * d, ...plan };
      if (best && best.bad === 0) break;
    }
    if (best) cuts.push(best);
  }
  const pieces = splitAlongX(sh, cuts);
  return axis === 'x' ? pieces : pieces.map(swapShapes);
}

// recursive: cut across the longer side until every piece fits (either orientation)
function splitShapes(shapes: Shape[], maxW: number, maxH: number, t: number, depth = 0): Shape[][] {
  const b = bbox(shapes.map((s) => s.outer));
  const lim = Math.max(maxW, maxH), other = Math.min(maxW, maxH);
  if ((b.w <= maxW && b.h <= maxH) || (b.w <= maxH && b.h <= maxW) || depth > 3) return [shapes];
  const axis = b.w >= b.h ? 'x' : 'y';
  const len = axis === 'x' ? b.w : b.h, wid = axis === 'x' ? b.h : b.w;
  const cap = wid <= other ? lim : other;
  const n = Math.max(2, Math.ceil(len / (cap * 0.94)));
  return splitOnce(shapes, axis, n, t).flatMap((p) => splitShapes(p, maxW, maxH, t, depth + 1));
}

/*
 * part: IR part; maxW x maxH: usable sheet area (either orientation is allowed).
 * Returns the pieces (IR parts), or null when the part fits as it is.
 */
export function splitPart(part: PartIR, maxW: number, maxH: number, kerf: number): PartIR[] | null {
  const b = part.box;
  if ((b.w <= maxW && b.h <= maxH) || (b.w <= maxH && b.h <= maxW)) return null;
  const pieces = splitShapes(part.shapes, maxW, maxH, part.t).filter((sh) => sh.length);
  return pieces.map((sh, i): PartIR => ({
    ...part,
    code: part.code + String.fromCharCode(97 + i),
    shapes: sh,
    cut: offsetShapes(sh, kerf / 2),
    engrave: clipLines(part.engrave, sh),
    box: bbox(sh.map((s) => s.outer)),
    area: shapesArea(sh),
    piece: [i + 1, pieces.length],
  }));
}

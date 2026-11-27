/*
 * Raster nesting. Each part (with its label strip) is rasterised on a 1 mm grid at four
 * rotations; parts go largest first into the first sheet where they fit, at the lowest
 * position. Holes in parts are free space, so small parts can land inside rings.
 *
 * Sheet coordinates: mm, origin top-left, Y down (as in the exported SVG).
 */
import { offsetShapes, bbox } from './poly';
import { textUnits } from './font';
import type { Placement, Poly, Pt, Shape, SheetLayout } from '../types';

/** a part to place; items sharing a key are identical and share their rasters */
export interface NestItem { id: number; cut: Shape[]; area: number; label: string | null; key?: string }
export interface NestOpts { w: number; h: number; margin?: number; gap?: number; labelH?: number }

type Span = [number, number];
interface Raster {
  k: number; cw: number; ch: number; rows: Span[][]; cells: number;
  // translation from rotated part coords to cell-grid coords (mm)
  dx: number; dy: number; labelAt: Pt | null;
}

const RES = 1; // mm per cell

// local (Y up) -> drawing (Y down) -> rotated by k * 90 degrees
function rotPt([x, y]: Pt, k: number): Pt {
  const yd = -y;
  switch (k & 3) {
    case 0: return [x, yd];
    case 1: return [-yd, x];
    case 2: return [-x, -yd];
    default: return [yd, -x];
  }
}

function rasterize(rings: Poly[], W: number, H: number): Span[][] {
  // rows of merged cell spans; rings already in grid space (cells)
  const buckets = Array.from({ length: H }, (): Pt[] => []);
  for (const ring of rings) {
    for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
      const a = ring[k], b = ring[i];
      const j0 = Math.max(0, Math.floor(Math.min(a[1], b[1]))), j1 = Math.min(H - 1, Math.floor(Math.max(a[1], b[1])));
      for (let j = j0; j <= j1; j++) buckets[j].push(a, b);
    }
  }
  const rows = Array.from({ length: H }, (): Span[] => []);
  const samples = [0.02, 0.5, 0.98];
  for (let j = 0; j < H; j++) {
    const spans: Span[] = [], E = buckets[j];
    for (const sy of samples) {
      const y = j + sy, xs: number[] = [];
      for (let e = 0; e < E.length; e += 2) {
        const [x1, y1] = E[e], [x2, y2] = E[e + 1];
        if (y1 > y !== y2 > y) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) spans.push([Math.floor(xs[i]), Math.min(W - 1, Math.floor(xs[i + 1]))]);
    }
    // also cover vertices that fall inside this row (thin spikes)
    for (let e = 0; e < E.length; e++) { const [x, y] = E[e]; if (y >= j && y < j + 1) spans.push([Math.floor(x), Math.floor(x)]); }
    spans.sort((a, b) => a[0] - b[0]);
    const merged: Span[] = [];
    for (const s of spans) {
      const a = Math.max(0, s[0]), b = Math.min(W - 1, s[1]);
      if (b < a) continue;
      if (merged.length && a <= merged[merged.length - 1][1] + 1) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
      else merged.push([a, b]);
    }
    rows[j] = merged;
  }
  return rows;
}

function prepare(item: NestItem, k: number, gap: number, labelH: number): Raster {
  const grown = offsetShapes(item.cut, gap / 2);
  const rings = grown.flatMap((s) => [s.outer, ...s.holes]).map((r) => r.map((p) => rotPt(p, k)));
  const bb = bbox(rings);
  let W = bb.w, H = bb.h;
  let label: { w: number; h: number } | null = null;
  if (item.label) {
    const lw = textUnits(item.label) * (labelH / 6) + 1.5;
    label = { w: lw, h: labelH + 1.2 };
    W = Math.max(W, lw);
    H += label.h;
  }
  const cw = Math.ceil(W / RES) + 1, ch = Math.ceil(H / RES) + 1;
  const ox = (cw * RES - bb.w) / 2; // centre the part above its label
  const gridRings = rings.map((r) => r.map(([x, y]): Pt => [(x - bb.x0 + ox) / RES, (y - bb.y0) / RES]));
  if (label) {
    const lx0 = (cw * RES - label.w) / 2, ly0 = bb.h + 0.2;
    gridRings.push([[lx0, ly0], [lx0 + label.w, ly0], [lx0 + label.w, ly0 + label.h], [lx0, ly0 + label.h]].map(([x, y]): Pt => [x / RES, y / RES]));
  }
  const rows = rasterize(gridRings, cw, ch);
  let cells = 0;
  for (const r of rows) for (const [a, b] of r) cells += b - a + 1;
  return {
    k, cw, ch, rows, cells,
    // translation from rotated part coords to cell-grid coords (mm)
    dx: -bb.x0 + ox, dy: -bb.y0,
    labelAt: label ? [(cw * RES) / 2, bb.h + 0.2 + label.h / 2] : null,
  };
}

class Sheet {
  W: number; H: number;
  occ: Uint8Array[]; next: Int32Array[]; nextFree: Int32Array[];
  placed: Placement[]; free: number; rowFree: Int32Array;
  top: number;
  constructor(W: number, H: number) {
    this.W = W; this.H = H;
    this.occ = Array.from({ length: H }, () => new Uint8Array(W));
    this.next = Array.from({ length: H }, () => { const a = new Int32Array(W + 1); a.fill(W); return a; });
    this.nextFree = Array.from({ length: H }, () => Int32Array.from({ length: W + 1 }, (_, i) => i));
    this.placed = [];
    this.free = W * H;
    this.rowFree = new Int32Array(H).fill(W);
    this.top = 0; // rows above this one are completely full
  }
  refresh(j: number) {
    const o = this.occ[j], nx = this.next[j], nf = this.nextFree[j];
    nx[this.W] = this.W;
    nf[this.W] = this.W;
    for (let x = this.W - 1; x >= 0; x--) { nx[x] = o[x] ? x : nx[x + 1]; nf[x] = o[x] ? nf[x + 1] : x; }
  }
  fits(r: Raster, X: number, Y: number) {
    for (let j = 0; j < r.ch; j++) {
      const nx = this.next[Y + j], nf = this.nextFree[Y + j];
      for (const [a, b] of r.rows[j]) {
        const q = nx[X + a];
        if (q <= X + b) return nf[q] - a; // next X worth trying: span start on the next free cell
      }
    }
    return -1;
  }
  find(r: Raster): Pt | null {
    if (r.cells > this.free) return null;
    while (this.top < this.H && this.rowFree[this.top] === 0) this.top++;
    for (let Y = this.top; Y + r.ch <= this.H; Y++) {
      let X = 0;
      while (X + r.cw <= this.W) {
        const nxt = this.fits(r, X, Y);
        if (nxt < 0) return [X, Y];
        X = Math.max(X + 1, nxt);
      }
    }
    return null;
  }
  put(r: Raster, X: number, Y: number) {
    for (let j = 0; j < r.ch; j++) {
      const o = this.occ[Y + j];
      for (const [a, b] of r.rows[j]) for (let x = a; x <= b; x++) { if (!o[X + x]) { this.free--; this.rowFree[Y + j]--; } o[X + x] = 1; }
      this.refresh(Y + j);
    }
  }
}

/*
 * items: [{ id, cut, label, key? }]  (items sharing a key are identical and share their rasters)
 * sheet: { w, h } in mm; margin: free border; gap: space between parts
 * returns { sheets: [{ w, h, placements: [{ id, k, tx, ty, label: [x, y] }] }], failed: [id] }
 */
export function nest(items: NestItem[], { w, h, margin = 5, gap = 2, labelH = 2.4 }: NestOpts): { sheets: SheetLayout[]; failed: number[] } {
  const W = Math.floor((w - 2 * margin) / RES), H = Math.floor((h - 2 * margin) / RES);
  const order = items.slice().sort((a, b) => b.area - a.area);
  const sheets: Sheet[] = [];
  const failed: number[] = [];
  const cache = new Map<string | number, Raster[]>();
  for (const it of order) {
    const key = it.key || it.id;
    if (!cache.has(key)) cache.set(key, [0, 1].map((k) => prepare(it, k, gap, labelH)).filter((r) => r.cw <= W && r.ch <= H));
    const rots = cache.get(key)!;
    if (!rots.length) { failed.push(it.id); continue; }
    let done = false;
    for (const sh of [...sheets, null]) {
      const s = sh || new Sheet(W, H);
      let best: { r: Raster; pos: Pt } | null = null;
      for (const r of rots) {
        const pos = s.find(r);
        if (pos && (!best || pos[1] + r.ch < best.pos[1] + best.r.ch || (pos[1] + r.ch === best.pos[1] + best.r.ch && pos[0] < best.pos[0])))
          best = { r, pos };
      }
      if (best) {
        if (!sh) sheets.push(s);
        s.put(best.r, best.pos[0], best.pos[1]);
        const ox = margin + best.pos[0] * RES, oy = margin + best.pos[1] * RES;
        s.placed.push({
          id: it.id, k: best.r.k,
          tx: ox + best.r.dx, ty: oy + best.r.dy,
          label: best.r.labelAt ? [ox + best.r.labelAt[0], oy + best.r.labelAt[1]] : null,
        });
        done = true;
        break;
      }
    }
    if (!done) failed.push(it.id);
  }
  return { sheets: sheets.map((s) => ({ w, h, placements: s.placed })), failed };
}

// Map a local part point into sheet coordinates for a placement
export const placePt = (p: Pt, pl: Placement): Pt => {
  const [x, y] = rotPt(p, pl.k);
  return [x + pl.tx, y + pl.ty];
};

// 2D polygon tools on top of Clipper. Polygons are arrays of [x, y] in mm.
import ClipperLib from 'clipper-lib';
import type { Box, Poly, Pt, Shape } from '../types';

const S = 10000;
const toP = (pts: Poly): ClipperLib.Path => pts.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }));
const fromP = (path: ClipperLib.Path): Poly => path.map((p) => [p.X / S, p.Y / S]);

export function area(pts: Poly) {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
export const ccw = (pts: Poly) => (area(pts) < 0 ? pts.slice().reverse() : pts);
export const cw = (pts: Poly) => (area(pts) > 0 ? pts.slice().reverse() : pts);

// ---------- primitives ----------
export const rect = (x0: number, y0: number, x1: number, y1: number): Poly => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const rectC = (cx: number, cy: number, w: number, h: number) => rect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);

export function circle(cx: number, cy: number, r: number, n = 0): Poly {
  n = n || Math.max(24, Math.min(160, Math.round(r * 6)));
  const out: Poly = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

export function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 0): Poly {
  n = n || Math.max(6, Math.round((Math.abs(a1 - a0) * r) / 0.6));
  const out: Poly = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

// Round arch opening: x0..x1, from y0 up to the springing line ys, half circle on top
export function roundArch(x0: number, x1: number, y0: number, ys: number): Poly {
  const r = (x1 - x0) / 2;
  return [[x0, y0], [x1, y0], [x1, ys], ...arc(x0 + r, ys, r, 0, Math.PI).slice(1, -1), [x0, ys]];
}

// Pointed (gothic) arch: two arcs of radius k * width meeting at the apex
export function pointedArch(x0: number, x1: number, y0: number, ys: number, k = 1): Poly {
  const w = x1 - x0, r = w * k;
  const apexY = ys + Math.sqrt(r * r - (r - w / 2) ** 2);
  const out: Poly = [[x0, y0], [x1, y0], [x1, ys]];
  const aR0 = 0, aR1 = Math.atan2(apexY - ys, x0 + w / 2 - (x1 - r));
  for (let i = 1; i < 10; i++) {
    const a = aR0 + ((aR1 - aR0) * i) / 10;
    out.push([x1 - r + r * Math.cos(a), ys + r * Math.sin(a)]);
  }
  out.push([x0 + w / 2, apexY]);
  for (let i = 9; i > 0; i--) {
    const a = aR0 + ((aR1 - aR0) * i) / 10;
    out.push([x0 + r - r * Math.cos(a), ys + r * Math.sin(a)]);
  }
  out.push([x0, ys]);
  return out;
}

export const translate = (pts: Poly, dx: number, dy: number): Poly => pts.map(([x, y]) => [x + dx, y + dy]);
export function rotate(pts: Poly, a: number, cx = 0, cy = 0): Poly {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}

export function bbox(list: Poly[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pts of list) for (const [x, y] of pts) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

export function hull(points: ArrayLike<number>[]): Poly {
  const p = points.map((q): Pt => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const crs = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Poly = [], up: Poly = [];
  for (const q of p) {
    while (lo.length >= 2 && crs(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-12) lo.pop();
    lo.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && crs(up[up.length - 2], up[up.length - 1], q) <= 1e-12) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

// ---------- shapes: { outer, holes[] } ----------
function treeToShapes(tree: ClipperLib.PolyNode): Shape[] {
  const shapes: Shape[] = [];
  const walk = (node: ClipperLib.PolyNode) => {
    for (const ch of node.Childs()) {
      if (ch.IsHole()) continue;
      const outer = ccw(fromP(ch.Contour()));
      const holes: Poly[] = [];
      for (const h of ch.Childs()) {
        holes.push(cw(fromP(h.Contour())));
        walk(h);
      }
      if (Math.abs(area(outer)) > 0.02) shapes.push({ outer, holes: holes.filter((h) => Math.abs(area(h)) > 0.005) });
    }
  };
  walk(tree);
  return shapes;
}

// (union of adds) minus (union of subs)
export function solid(adds: Poly[], subs: Poly[] = []): Shape[] {
  const c = new ClipperLib.Clipper();
  c.AddPaths(adds.map((p) => toP(ccw(p))), ClipperLib.PolyType.ptSubject, true);
  if (subs.length) c.AddPaths(subs.map((p) => toP(ccw(p))), ClipperLib.PolyType.ptClip, true);
  const tree = new ClipperLib.PolyTree();
  c.Execute(subs.length ? ClipperLib.ClipType.ctDifference : ClipperLib.ClipType.ctUnion, tree,
    ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return treeToShapes(tree);
}

export function unionPolys(polys: Poly[]) {
  return solid(polys).flatMap((s) => [s.outer, ...s.holes]);
}

const shapesToPaths = (shapes: Shape[]) => shapes.flatMap((s) => [toP(ccw(s.outer)), ...s.holes.map((h) => toP(cw(h)))]);

// Grow (d > 0) or shrink shapes; holes move the opposite way automatically
export function offsetShapes(shapes: Shape[], d: number, round = false): Shape[] {
  if (Math.abs(d) < 1e-6) return shapes;
  const co = new ClipperLib.ClipperOffset(2, 0.02 * S);
  co.AddPaths(shapesToPaths(shapes), round ? ClipperLib.JoinType.jtRound : ClipperLib.JoinType.jtMiter,
    ClipperLib.EndType.etClosedPolygon);
  const tree = new ClipperLib.PolyTree();
  co.Execute(tree, d * S);
  return treeToShapes(tree);
}

function shapesOp(a: Shape[], b: Shape[], type: ClipperLib.ClipType) {
  const c = new ClipperLib.Clipper();
  c.AddPaths(shapesToPaths(a), ClipperLib.PolyType.ptSubject, true);
  if (b.length) c.AddPaths(shapesToPaths(b), ClipperLib.PolyType.ptClip, true);
  const tree = new ClipperLib.PolyTree();
  c.Execute(type, tree, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return treeToShapes(tree);
}
export const unionShapes = (a: Shape[], b: Shape[]) => shapesOp(a, b, ClipperLib.ClipType.ctUnion);
export const diffShapes = (a: Shape[], b: Shape[]) => shapesOp(a, b, ClipperLib.ClipType.ctDifference);

export function intersectShapes(a: Shape[], b: Shape[]) {
  const c = new ClipperLib.Clipper();
  c.AddPaths(shapesToPaths(a), ClipperLib.PolyType.ptSubject, true);
  c.AddPaths(shapesToPaths(b), ClipperLib.PolyType.ptClip, true);
  const tree = new ClipperLib.PolyTree();
  c.Execute(ClipperLib.ClipType.ctIntersection, tree, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return treeToShapes(tree);
}

export function shapesArea(shapes: Shape[]) {
  return shapes.reduce((s, sh) => s + Math.abs(area(sh.outer)) - sh.holes.reduce((q, h) => q + Math.abs(area(h)), 0), 0);
}

export function insideShapes(shapes: Shape[], x: number, y: number) {
  let inside = false;
  for (const sh of shapes) for (const ring of [sh.outer, ...sh.holes]) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

// Distance from a point to the nearest edge of the shapes
export function edgeDistance(shapes: Shape[], x: number, y: number) {
  let best = Infinity;
  for (const sh of shapes) for (const ring of [sh.outer, ...sh.holes]) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j], [bx, by] = ring[i];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      let s = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
      s = Math.max(0, Math.min(1, s));
      const d = Math.hypot(x - ax - s * dx, y - ay - s * dy);
      if (d < best) best = d;
    }
  }
  return best;
}

export function perimeter(shapes: Shape[]) {
  let p = 0;
  for (const sh of shapes) for (const ring of [sh.outer, ...sh.holes])
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      p += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
  return p;
}

// Inset or outset a closed convex/regular polygon by d along each edge normal (CCW input, d > 0 = outward)
export function offsetPolygonEdges(pts: Poly, d: number): Poly {
  pts = ccw(pts);
  const n = pts.length, lines: { p: Pt; d: Pt }[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    const nx = dy / l, ny = -dx / l;
    lines.push({ p: [a[0] + nx * d, a[1] + ny * d], d: [dx / l, dy / l] });
  }
  const out: Poly = [];
  for (let i = 0; i < n; i++) {
    const L1 = lines[(i + n - 1) % n], L2 = lines[i];
    const den = L1.d[0] * L2.d[1] - L1.d[1] * L2.d[0];
    if (Math.abs(den) < 1e-9) { out.push(L2.p); continue; }
    const s = ((L2.p[0] - L1.p[0]) * L2.d[1] - (L2.p[1] - L1.p[1]) * L2.d[0]) / den;
    out.push([L1.p[0] + L1.d[0] * s, L1.p[1] + L1.d[1] * s]);
  }
  return out;
}

// clip open polylines to shapes (engraving never leaves its part)
export function clipLines(lines: Poly[], shapes: Shape[]): Poly[] {
  if (!lines.length) return [];
  const c = new ClipperLib.Clipper();
  for (const l of lines) c.AddPath(l.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) })), ClipperLib.PolyType.ptSubject, false);
  for (const sh of shapes) for (const ring of [sh.outer, ...sh.holes])
    c.AddPath(ring.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) })), ClipperLib.PolyType.ptClip, true);
  const tree = new ClipperLib.PolyTree();
  c.Execute(ClipperLib.ClipType.ctIntersection, tree, ClipperLib.PolyFillType.pftEvenOdd, ClipperLib.PolyFillType.pftEvenOdd);
  return ClipperLib.Clipper.OpenPathsFromPolyTree(tree).map((p) => p.map((q): Pt => [q.X / S, q.Y / S])).filter((p) => p.length > 1);
}

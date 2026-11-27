import { insideShapes } from '../src/geom/poly';
import { partPoint as toWorldP, partLocal } from '../src/geom/map';
import type { PartIR, Shape, Vec3 } from '../src/types';

function worldBox(p: PartIR) {
  const b = p.box, pts: Vec3[] = [];
  const xs = p.bend ? Array.from({ length: 9 }, (_, i) => b.x0 + ((b.x1 - b.x0) * i) / 8) : [b.x0, b.x1];
  for (const x of xs) for (const y of [b.y0, b.y1]) for (const z of [0, p.t]) pts.push(toWorldP(p, x, y, z));
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((q) => q[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...pts.map((q) => q[i])));
  return { lo, hi };
}

const inset = (shapes: Shape[], x: number, y: number, e: number) => insideShapes(shapes, x - e, y - e) && insideShapes(shapes, x + e, y - e) && insideShapes(shapes, x + e, y + e) && insideShapes(shapes, x - e, y + e);

export function collisions(parts: PartIR[], step = 0.6, eps = 0.12) {
  const boxes = parts.map(worldBox);
  const hits = new Map<string, number>();
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], b = p.box;
    const others = [];
    for (let j = 0; j < parts.length; j++) {
      if (j === i) continue;
      const A = boxes[i], B = boxes[j];
      if (A.lo.every((v, k) => v <= B.hi[k] + 0.01) && B.lo.every((v, k) => v <= A.hi[k] + 0.01)) others.push(j);
    }
    if (!others.length) continue;
    for (let x = b.x0 + step / 2; x < b.x1; x += step) for (let y = b.y0 + step / 2; y < b.y1; y += step) {
      if (!inset(p.shapes, x, y, eps)) continue;
      for (const zf of [0.25, 0.75]) {
        const w = toWorldP(p, x, y, p.t * zf);
        for (const j of others) {
          const q = parts[j], B = boxes[j];
          if (w[0] < B.lo[0] || w[0] > B.hi[0] || w[1] < B.lo[1] || w[1] > B.hi[1] || w[2] < B.lo[2] || w[2] > B.hi[2]) continue;
          const l = partLocal(q, w);
          if (l[2] <= eps || l[2] >= q.t - eps) continue;
          if (!inset(q.shapes, l[0], l[1], eps)) continue;
          const key = i < j ? `${i}-${j}` : `${j}-${i}`;
          hits.set(key, (hits.get(key) || 0) + 1);
        }
      }
    }
  }
  return [...hits.entries()].map(([k, n]) => {
    const [i, j] = k.split('-').map(Number);
    return { a: parts[i], b: parts[j], n, vol: (n / 2) * step * step * 0.25 * parts[i].t };
  }).filter((h) => h.n > 2).sort((a, b) => b.n - a.n);
}


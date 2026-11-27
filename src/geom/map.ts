// Where a point of a part is in the world, and back: flat parts through their frame, bent panels
// through their bend (see Bend in types.ts).
import { toWorld, toLocal, add, mul, sub, dot } from './vec';
import type { Bend, PartIR, Vec3 } from '../types';

function seg(b: Bend, x: number) {
  const A = b.acc;
  let i = 0;
  if (x <= A[0]) i = 0;
  else if (x >= A[A.length - 1]) i = A.length - 2;
  else { let lo = 0, hi = A.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m] <= x) lo = m; else hi = m; } i = lo; }
  const f = (x - A[i]) / Math.max(1e-9, A[i + 1] - A[i]);
  return { i, f };
}

export function bendPoint(b: Bend, t: number, x: number, y: number, z: number): Vec3 {
  const { i, f } = seg(b, x);
  const m = add(mul(b.mid[i], 1 - f), mul(b.mid[i + 1], f));
  const n = add(mul(b.nrm[i], 1 - f), mul(b.nrm[i + 1], f));
  const ln = Math.hypot(n[0], n[1], n[2]) || 1;
  return add(add(m, mul(b.v, y)), mul(n, (z - t / 2) / ln));
}

/** world point of a part's local point (z from 0 to t through the sheet) */
export function partPoint(p: PartIR, x: number, y: number, z: number): Vec3 {
  return p.bend ? bendPoint(p.bend, p.t, x, y, z) : toWorld(p.frame, x, y, z);
}

/** local point of a world point (nearest place along a bent panel) */
export function partLocal(p: PartIR, w: Vec3): Vec3 {
  if (!p.bend) return toLocal(p.frame, w);
  const b = p.bend;
  let best: Vec3 = [0, 0, Infinity];
  let bd = Infinity;
  for (let i = 0; i + 1 < b.mid.length; i++) {
    // the cross-section plane through the segment: project onto it (v is constant)
    const y = dot(sub(w, b.mid[i]), b.v);
    const q = sub(w, mul(b.v, y));
    const d = sub(b.mid[i + 1], b.mid[i]), L2 = dot(d, d);
    let f = L2 ? dot(sub(q, b.mid[i]), d) / L2 : 0;
    f = Math.max(0, Math.min(1, f));
    const m = add(b.mid[i], mul(d, f));
    const n = add(mul(b.nrm[i], 1 - f), mul(b.nrm[i + 1], f));
    const ln = Math.hypot(n[0], n[1], n[2]) || 1;
    const off = sub(q, m);
    const h = dot(off, n) / ln;
    const along = sub(off, mul(n, h / ln));
    const dist = Math.hypot(along[0], along[1], along[2]) + (f <= 0 || f >= 1 ? 0 : 0);
    if (dist < bd) { bd = dist; best = [b.acc[i] + (b.acc[i + 1] - b.acc[i]) * f, y, h + p.t / 2]; }
  }
  return bd > 0.5 ? [best[0], best[1], Infinity] : best;
}

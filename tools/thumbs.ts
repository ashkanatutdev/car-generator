// Writes src/cars/thumbs-data.ts: a painted side view of every car for the car list, drawn from
// the car's own parts (every part projected onto the left side, nearest last), on a 112 x 112 grid.
// usage: npx tsx tools/thumbs.ts
import fs from 'node:fs';
import { CARS } from '../src/cars/index';
import { generate } from '../src/generate';
import { partPoint } from '../src/geom/map';
import type { Poly } from '../src/types';

const out: Record<string, [string, string][]> = {};

// Ramer-Douglas-Peucker on a closed ring
function simplify(pts: number[][], eps: number): number[][] {
  if (pts.length < 4) return pts;
  const rdp = (a: number, b: number, keep: boolean[]) => {
    let best = -1, bd = eps;
    const [x1, y1] = pts[a], [x2, y2] = pts[b], L = Math.hypot(x2 - x1, y2 - y1) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((x2 - x1) * (y1 - pts[i][1]) - (x1 - pts[i][0]) * (y2 - y1)) / L;
      if (d > bd) { bd = d; best = i; }
    }
    if (best >= 0) { keep[best] = true; rdp(a, best, keep); rdp(best, b, keep); }
  };
  const keep = pts.map(() => false);
  const mid = Math.floor(pts.length / 2);
  keep[0] = keep[mid] = keep[pts.length - 1] = true;
  rdp(0, mid, keep); rdp(mid, pts.length - 1, keep);
  return pts.filter((_, i) => keep[i]);
}
for (const m of CARS) {
  const r = generate(m, { t: 3, kerf: 0, size: m.defaultSize, sheet: { w: 600, h: 600 }, opt: {} });
  const colors = Object.fromEntries(m.paint!.groups.map((g) => [g.key, g.color]));
  const items = r.parts.map((p) => {
    const proj = (ring: Poly) => ring.map(([x, y]) => { const w = partPoint(p, x, y, p.t); return [w[0], w[2], w[1]]; });
    const rings = p.shapes.flatMap((s) => [s.outer, ...s.holes]).map(proj);
    const ys = rings.flat().map((q) => q[2]);
    return { rings, y: Math.max(...ys), fill: colors[p.paint || 'body'] || '#888' };
  });
  // the view from the left (+y): nearest drawn last
  items.sort((a, b) => a.y - b.y);
  const xs = items.flatMap((i) => i.rings.flat().map((q) => q[0])), zs = items.flatMap((i) => i.rings.flat().map((q) => q[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z1 = Math.max(...zs);
  const sc = Math.min(100 / (x1 - x0), 70 / z1), cx = 56;
  // the car faces right; its wheels stand on the ground line at 96
  const X = (x: number) => (cx + (x - (x0 + x1) / 2) * sc).toFixed(1), Z = (z: number) => (96 - z * sc).toFixed(1);
  out[m.id] = items.map((i) => [i.rings.map((ring) => simplify(ring.map(([x, z]) => [+X(x), +Z(z)]), 0.4)).filter((r) => r.length > 2)
    .map((ring) => 'M' + ring.map(([x, z]) => `${x} ${z}`).join('L') + 'Z').join(''), i.fill] as [string, string]).filter(([d]) => d.length);
}
const body = `// Written by tools/thumbs.ts from the cars' own parts: do not edit by hand.\nexport const THUMB_PATHS: Record<string, [string, string][]> = ${JSON.stringify(out)};\n`;
fs.writeFileSync(new URL('../src/cars/thumbs-data.ts', import.meta.url), body);
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.length} paths`).join('\n'), (body.length / 1024).toFixed(0), 'kB');

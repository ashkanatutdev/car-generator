// Bubble Bug: the round family compact of the fifties. A domed roof in four facets, a short
// bonnet over the luggage space, the engine lid sloping down at the back, round fenders standing
// proud of the body, running boards between them. Hubcap wheels.
import { Kit } from '../geom/kit';
import { circle, rect } from '../geom/poly';
import { Body, type Plate } from './body';
import { COMMON_OPTIONS, REF, maxLength, paintGroups, paintOf, roundRect, smooth } from './common';
import type { BuildArgs, CarModel, Poly, Pt } from '../types';

function build({ t, kerf, size, opt, joints = true }: BuildArgs) {
  const kit = new Kit({ t, kerf, joints });
  const k = size / REF;
  const P = (s: number, z: number): Pt => [s * k, z * k];
  const det = !!opt.details, win = !!opt.windows;
  const glass = (f: number) => (p: Plate): Poly[] => (win ? [roundRect(p.a0 + f, f, p.a1 - f, p.Wi - f, 2.5)] : []);
  const r = 16 * k;
  const b = new Body(kit, {
    L: size, W: 80 * k, start: P(2, 18), round: 4 * k, paint: 'body',
    skin: [
      { to: P(0, 30), code: 'K1', name: 'Front apron', detail: (p) => { if (det) for (const f of [0.35, 0.6]) p.line([[p.a0 + (p.a1 - p.a0) * f, -p.Wi * 0.3], [p.a0 + (p.a1 - p.a0) * f, p.Wi * 0.3]]); } },
      { to: P(14, 38), code: 'K2', name: 'Bonnet nose', detail: (p) => { if (det) { p.ring((p.a0 + p.a1) / 2, 0, 2.2 * k); } } },
      { to: P(70, 46), code: 'K3', name: 'Bonnet', detail: (p) => { if (det) p.line([[p.a0 + 6, 0], [p.a1 - 8, 0]]); } },
      { to: P(88, 66), code: 'K4', name: 'Windscreen', paint: 'glass', glass: glass(3.2) },
      { to: P(108, 74), code: 'K5', name: 'Roof front', paint: 'roof' },
      { to: P(134, 71), code: 'K6', name: 'Roof', paint: 'roof' },
      { to: P(160, 58), code: 'K7', name: 'Rear window', paint: 'glass', glass: glass(4) },
      { to: P(190, 38), code: 'K8', name: 'Engine lid', detail: (p) => {
        if (!det) return;
        // cooling vents: short slats across the top of the lid
        const a = p.a0 + 4;
        for (let i = 0; i < 5; i++) for (const y of [-1, 1]) p.line([[a + i * 2.2, y * 2.5], [a + i * 2.2, y * p.Wi * 0.32]]);
      } },
      { to: P(200, 20), code: 'K9', name: 'Tail panel', detail: (p) => {
        if (!det) return;
        // number plate
        const c = (p.a0 + p.a1) / 2;
        p.line([[c - 3.2 * k, -9 * k], [c + 3.2 * k, -9 * k], [c + 3.2 * k, 9 * k], [c - 3.2 * k, 9 * k], [c - 3.2 * k, -9 * k]]);
      } },
    ],
    axles: [{ s: 40 * k, r, style: 'hubcap', arch: 2 * k }, { s: 158 * k, r, style: 'hubcap', arch: 2 * k }],
    windows: win ? [
      [P(84, 50), P(93, 64), P(113, 68), P(122, 67), P(122, 50)],
      [P(127, 50), P(127, 66), P(138, 65), P(152, 55), P(152, 50)],
    ] : [],
    extra: [
      // round fenders and the running board between them
      ...[40, 158].map((s) => smooth([P(s - 24, 18), P(s - 22, 30), P(s - 12, 40), P(s, 43), P(s + 12, 40), P(s + 22, 30), P(s + 24, 18)], 6)).map((c): Poly => [...c, P(c[c.length - 1][0] / k, 14), P(c[0][0] / k, 14)]),
      rect(56 * k, 10 * k, 142 * k, 19 * k),
    ],
  });
  const zf = b.zf;
  if (opt.interior) {
    // dashboard under the windscreen
    const sd = 76 * k;
    const dash = b.bulkhead({ s: sd, top: Math.min(b.innerTop(sd - t, sd + t) - 0.6, zf + 26 * k), code: 'P1', name: 'Dashboard' });
    if (det) { dash.ring(b.Wi * 0.22, zf + 18 * k, 3 * k); dash.ring(b.Wi * 0.22, zf + 18 * k, 1.2 * k); dash.line([[-b.Wi * 0.1, zf + 14 * k], [-b.Wi * 0.35, zf + 14 * k]]); }
    // front buckets and the rear bench
    b.seat({ sb: 114 * k, sf: 96 * k, zc: zf + 12 * k, zt: zf + 36 * k, code: 'P2', cushion: 'S1', buckets: [b.Wi / 4, -b.Wi / 4] });
    const sr = 140 * k;
    b.seat({ sb: sr, sf: 124 * k, zc: zf + 12 * k, zt: Math.min(zf + 34 * k, b.innerTop(sr - t, sr + t) - 0.6), code: 'P3', cushion: 'S2' });
  }
  b.skin();
  b.running();
  b.bumper('front', { z: 20 * k, depth: 5 * k, over: 3 * k, code: 'U1' });
  b.bumper('rear', { z: 22 * k, depth: 5 * k, over: 3 * k, code: 'U2' });
  if (det) {
    // door, handle, sill line, the fender beads
    b.sideLine([P(86, 49), P(86, 24), P(124, 24), P(124, 49)]);
    b.sideLine([P(117, 46), P(122, 46)]);
    b.sideLine([P(60, 19.5), P(138, 19.5)]);
    b.sideLine(circle(12 * k, 34 * k, 3.2 * k, 24).concat([[12 * k + 3.2 * k, 34 * k]]));
  }
  return kit;
}

export const bug: CarModel = {
  id: 'bug',
  name: 'Bubble Bug',
  style: 'Classic round compact',
  sizeLabel: 'Length',
  defaultSize: 200,
  minSize: () => 150,
  maxSize: (sheet, m) => maxLength('bug', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.44 * L, 0.37 * L],
  build,
  paint: { groups: paintGroups({ body: '#7fa8c9', roof: '#7fa8c9', trim: '#cfd3d8', tyre: '#2d2b2a', inside: '#9b6a45', glass: '#7fa8c9' }), of: paintOf },
};

// City Mini: the sixties British small car, drawn from its real proportions (3.05 m long, 2.04 m
// wheelbase, 10 inch wheels) at 200 mm. Upright front panel with the grille and round headlamps,
// bent bonnet and roof, contrast roof, flat rear window and a bent boot lid, wheel-arch lips,
// external seams, sliding-window doors, a central speedometer, small steel wheels at the corners.
import { Kit } from '../geom/kit';
import { rect } from '../geom/poly';
import { Body } from './body';
import { COMMON_OPTIONS, REF, maxLength, paintGroups, paintOf, roundRect, smooth } from './common';
import type { BuildArgs, CarModel, Pt } from '../types';

function build({ t, kerf, size, opt, joints = true }: BuildArgs) {
  const kit = new Kit({ t, kerf, joints });
  const k = size / REF;
  const P = (s: number, z: number): Pt => [s * k, z * k];
  const C = (pts: [number, number][], n = 8) => smooth(pts.map(([s, z]) => P(s, z)), n);
  const det = opt.details !== false, win = opt.windows !== false;
  const r = 17 * k, W = 84 * k;
  const sF = 30 * k, sR = 163 * k;

  const b = new Body(kit, {
    L: size, W,
    panels: [
      {
        code: 'K1', name: 'Front panel', path: [P(1, 19), P(2.6, 50)],
        detail: (p) => {
          if (!det) return;
          // the seam across the top, the badge over the grille
          const a = p.aAtZ(47 * k) ?? p.a1 - 3;
          p.line([[a, p.Wi * 0.47], [a, -p.Wi * 0.47]]);
        },
      },
      {
        code: 'K2', name: 'Bonnet', path: C([[2.6, 50], [4.2, 53.6], [10, 55.8], [30, 57.2], [50, 58]]),
        detail: (p) => {
          if (!det) return;
          const a0 = p.aAtS(10 * k) ?? p.a0 + 6, a1 = p.a1 - 2.5 * k;
          p.line([[a0, 0], [a1, 0]]);
          // the bonnet's edge seams and its handle and badge at the front
          p.line([[a0 - 2 * k, p.Wi * 0.44], [a1, p.Wi * 0.44]]);
          p.line([[a0 - 2 * k, -p.Wi * 0.44], [a1, -p.Wi * 0.44]]);
          const ah = p.aAtS(7 * k) ?? p.a0 + 4;
          p.line([[ah, 3 * k], [ah, -3 * k]]);
          // wiper arms
          for (const y of [p.Wi * 0.3, -p.Wi * 0.05]) p.line([[p.a1 - 2 * k, y], [p.a1 - 4.5 * k, y - p.Wi * 0.22]]);
        },
      },
      { code: 'K3', name: 'Windscreen', path: [P(50, 58), P(66, 82)], paint: 'glass', glass: (p) => (win ? [roundRect(p.a0 + 3.4, 3.4, p.a1 - 3.4, p.Wi - 3.4, 2.4)] : []) },
      {
        code: 'K4', name: 'Roof', paint: 'roof', path: C([[66, 82], [70, 85.6], [78, 87.4], [120, 88.2], [166, 87.4], [174, 85.6], [178, 82.5]]),
        detail: (p) => { if (det) for (const y of [p.Wi * 0.45, -p.Wi * 0.45]) p.line([[p.a0 + 2, y], [p.a1 - 2, y]]); },
      },
      { code: 'K5', name: 'Rear window', path: [P(178, 82.5), P(184.5, 61)], paint: 'glass', glass: (p) => (win ? [roundRect(p.a0 + 3.4, 4.5 * k, p.a1 - 3.2, p.Wi - 4.5 * k, 2.4)] : []) },
      {
        code: 'K6', name: 'Boot lid', path: C([[184.5, 61], [188.6, 60], [190.8, 56.6], [191.8, 50], [192, 34]]),
        detail: (p) => {
          if (!det) return;
          const ah = p.aAtZ(52 * k);
          if (ah !== null) p.line([[ah, 4 * k], [ah, -4 * k]]);
          const a0 = p.aAtS(186 * k) ?? p.a0 + 2;
          p.line([[a0, p.Wi * 0.4], [p.a1 - 1.5, p.Wi * 0.4], [p.a1 - 1.5, -p.Wi * 0.4], [a0, -p.Wi * 0.4], [a0, p.Wi * 0.4]]);
        },
      },
      { code: 'K7', name: 'Rear valance', path: [P(192, 34), P(188.5, 17)] },
    ],
    bottom: [P(188.5, 17), P(176, 14), P(14, 14), P(1, 19)],
    axles: [{ s: sF, r, style: 'steel', arch: 1.8 * k, cap: 0.42 }, { s: sR, r, style: 'steel', arch: 1.8 * k, cap: 0.42 }],
    windows: win ? [
      [P(55, 61.5), P(66, 80), P(108, 84), P(108, 61.5)],
      [P(112, 61.5), P(112, 84), P(170, 84), P(179, 80), P(181, 61.5)],
    ] : [],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();

  if (opt.interior !== false) {
    const sd = 54 * k;
    const d = b.dashboard({ s: sd, top: Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 30 * k), yd: -Wi / 4, wheelR: 7.4 * k, column: 14 * k, detail: false });
    if (det) {
      // the central speedometer and the parcel shelf line
      const top = Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 30 * k);
      d.ring(0, top - 8 * k, 5 * k); d.ring(0, top - 8 * k, 3.6 * k); d.line([[0, top - 8 * k], [2.4 * k, top - 6.4 * k]]);
      d.line([[-Wi * 0.46, top - 15 * k], [Wi * 0.46, top - 15 * k]]);
    }
    const zc = zf + t + 10 * k;
    for (const [i, y] of [Wi / 4 + 0.3, -Wi / 4 - 0.3].entries()) b.seat({ sf: 78 * k, sb: 95 * k, y, w: Wi / 2 - 1.6, zc, zt: zc + 25 * k, code: i ? 'S4' : 'S1' });
    b.seat({ sf: 113 * k, sb: 130 * k, y: 0, w: Wi - 1, zc: zc - 1 * k, zt: zc + 21 * k, code: 'S7', bench: true });
    b.bulkhead({ s: 40 * k + 0, top: b.innerTop(38 * k, 44 * k) - 0.4, code: 'P2', name: 'Engine wall', face: 'front' });
    b.bulkhead({ s: 146 * k, top: zf + 18 * k, code: 'P3', name: 'Boot wall', face: 'back' });
  }
  b.shell();

  b.outerSides();
  // wheel-arch lips
  for (const [i, s] of [sF, sR].entries()) {
    const ra = r + 1.8 * k + 0.8 + 0.5, w = 3.4 * k;
    b.sideLayer([[...ringArc(s, r, ra + w, 180).map(([a, z]): Pt => [a, z]), ...ringArc(s, r, ra - 0.5, 180).reverse()]], { code: i ? 'B7' : 'B5', name: 'Arch lip', paint: 'body' });
  }
  if (det) {
    // door, hinges, handle, sliding window rail, the seams: A pillar, sill, roof gutter, rear wing
    b.sideLine([P(57, 59), P(57, 18), P(107, 18), P(108, 59)]);
    b.sideLine([P(57, 59), P(108, 59)]);
    for (const z of [26, 50]) b.sideLine([P(58.2, z), P(58.2, z + 4), P(60.6, z + 4), P(60.6, z), P(58.2, z)]);
    b.sideLine([P(100, 54.5), P(105, 54.5)]);
    b.sideLine([P(52.5, 60), P(51.8, 18)]);
    b.sideLine([P(14, 16.2), P(178, 16.2)]);
    b.sideLine([P(66, 84.6), P(176, 84.6)]);
    b.sideLine([P(181.5, 60), P(184, 17.5)]);
  }

  // ----- front: grille, headlamps, indicators -----
  const fp = b.panel('K1');
  const ga0 = fp.aAtZ(29 * k), ga1 = fp.aAtZ(43 * k);
  if (ga0 !== null && ga1 !== null) {
    const gw = 19 * k;
    const holes: [number, number][][] = [];
    const hy = gw - 3 * k - 1.8;
    for (let a = ga0 + 2; a + 1.3 < ga1 - 1.6; a += 2.5) holes.push([[a, -hy], [a, hy], [a + 1.3, hy], [a + 1.3, -hy]]);
    b.plaque(fp, [[ga0, -gw + 3 * k], [ga0, gw - 3 * k], [ga1 - 3 * k, gw], [ga1, gw - 1], [ga1, -gw + 1], [ga1 - 3 * k, -gw]], { code: 'D2', name: 'Grille', holes, lines: [[[ga0 + 0.8, 0], [ga1 - 0.8, 0]]] });
    const al = fp.aAtZ(40.5 * k);
    if (al !== null) for (const y of [Wi / 2 - 7.2 * k, -(Wi / 2 - 7.2 * k)]) b.lamp(fp, al, y, 5.6 * k, { code: 'L1', rings: 2 });
    const ai = fp.aAtZ(29.5 * k);
    if (ai !== null) for (const y of [Wi / 2 - 6.4 * k, -(Wi / 2 - 6.4 * k)]) b.lamp(fp, ai, y, 2.3 * k, { code: 'L4', name: 'Indicator' });
  }
  // ----- back: tail lamps, number plate -----
  {
    const tv = b.panel('K7');
    const a0 = tv.aAtZ(33 * k) ?? tv.a0 + 1, a1 = tv.aAtZ(24 * k) ?? tv.a1 - 2;
    for (const y of [Wi / 2 - 4.6 * k, -(Wi / 2 - 4.6 * k)]) b.plaque(tv, [[a0, y - 3.4 * k], [a0, y + 3.4 * k], [a1, y + 3.4 * k], [a1, y - 3.4 * k]], { code: 'D4', name: 'Tail lamp', paint: 'red', lines: [[[(a0 + a1) / 2, y - 3 * k], [(a0 + a1) / 2, y + 3 * k]]] });
    const am = tv.aAtZ(29 * k) ?? (a0 + a1) / 2;
    b.plaque(tv, [[am - 3 * k, -11 * k], [am - 3 * k, 11 * k], [am + 3 * k, 11 * k], [am + 3 * k, -11 * k]], { code: 'D6', name: 'Number plate', paint: 'lamp' });
  }
  b.bumper('front', { z: 21 * k, depth: 4 * k, over: 1.5 * k, code: 'U1', riders: 2, riderH: 8 * k });
  b.bumper('rear', { z: 20 * k, depth: 4 * k, over: 1.5 * k, code: 'U2', riders: 2, riderH: 7 * k });
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 60 * k, code: 'D7', name: 'Door mirror', prof: [[0, 56.4 * k], [0, 59.2 * k], [3.6 * k, 60 * k], [5.2 * k, 63 * k], [8.6 * k, 63 * k], [8.6 * k, 59.6 * k], [5.6 * k, 59.6 * k], [3.8 * k, 57.6 * k], [1.8 * k, 56.4 * k]] });
  }
  // the exhaust: a peg under the rear valance
  const rv = b.panel('K7');
  const ae = rv.aAtZ(18.2 * k);
  if (ae !== null) {
    const y = -Wi * 0.32, F = rv.surface(ae, y), sq = t - 0.08;
    rv.part.sub(rect(ae - sq / 2, Wi / 2 - y - sq / 2, ae + sq / 2, Wi / 2 - y + sq / 2));
    b.peg([F.o[0] - F.n[0] * t, F.o[1], F.o[2] - F.n[2] * t], F.n, F.u, t + 6 * k, 12, 'X8', 'Exhaust pipe');
  }
  return kit;
}

/** points on a half ring over a wheel (an arch lip), from the front of the arch over to its back */
function ringArc(s: number, za: number, rad: number, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) { const a = Math.PI - (Math.PI * i) / n; out.push([s + rad * Math.cos(a), za + rad * Math.sin(a)]); }
  // down to the sill at both ends
  return [[s - rad, za - 4], ...out, [s + rad, za - 4]];
}

export const mini: CarModel = {
  id: 'mini',
  name: 'City Mini',
  style: 'Sixties British small car',
  sizeLabel: 'Length',
  defaultSize: 200,
  minSize: () => 160,
  maxSize: (sheet, m) => maxLength('mini', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.48 * L, 0.44 * L],
  build,
  paint: { groups: paintGroups({ body: '#b5272f', roof: '#f1efe8', trim: '#d9dcdf', tyre: '#262422', inside: '#3a3633', lamp: '#f6f1de' }), of: paintOf },
};

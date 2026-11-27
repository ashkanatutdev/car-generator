// Piccola 500: the tiny Italian city car of the late fifties, from its real proportions (2.97 m
// long, 1.84 m wheelbase, 12 inch wheels) at 200 mm. A round nose with the chrome whiskers and the
// headlamps either side, a sloping bonnet, the fold-back canvas roof, a louvred engine lid at the
// back, rear-hinged doors, a chrome side strip and small chrome hubcaps.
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
  const r = 18 * k, W = 80 * k;
  const sF = 36 * k, sR = 160 * k;

  const b = new Body(kit, {
    L: size, W,
    panels: [
      { code: 'K1', name: 'Front panel', path: [P(3, 17), P(1, 35)] },
      {
        code: 'K2', name: 'Bonnet', path: C([[1, 35], [2.4, 39.5], [7, 43.5], [20, 48], [38, 52.4], [58, 57]]),
        detail: (p) => {
          if (!det) return;
          // the chrome whiskers and the badge on the nose
          const an = p.aAtS(4.5 * k) ?? p.a0 + 4;
          for (const sg of [-1, 1]) p.line([[an + 1.2 * k, sg * 2.5 * k], [an - 0.6 * k, sg * 9 * k], [an - 2.4 * k, sg * 16 * k]]);
          p.ring(an + 1.6 * k, 0, 2.4 * k);
          const a1 = p.a1 - 2.5 * k;
          for (const y of [p.Wi * 0.3, -p.Wi * 0.05]) p.line([[a1, y], [a1 - 3 * k, y - p.Wi * 0.22]]);
          p.line([[(p.aAtS(14 * k) ?? p.a0 + 10), 0], [p.a1 - 6 * k, 0]]);
        },
      },
      { code: 'K3', name: 'Windscreen', path: [P(58, 57), P(72, 80)], paint: 'glass', glass: (p) => (win ? [roundRect(p.a0 + 3.4, 3.6, p.a1 - 3.2, p.Wi - 3.6, 3)] : []) },
      {
        code: 'K4', name: 'Canvas roof', paint: 'roof', path: C([[72, 80], [78, 85], [88, 87.6], [118, 88.4], [132, 86.4], [141, 82.5]]),
        detail: (p) => {
          if (!det) return;
          // the folds of the canvas and its frame
          const aA = p.aAtS(80 * k) ?? p.a0 + 5, aB = p.aAtS(132 * k) ?? p.a1 - 6;
          p.line([[aA, p.Wi * 0.4], [aB, p.Wi * 0.4], [aB, -p.Wi * 0.4], [aA, -p.Wi * 0.4], [aA, p.Wi * 0.4]]);
          for (let i = 1; i < 6; i++) { const a = aA + ((aB - aA) * i) / 6; p.line([[a, p.Wi * 0.4], [a, -p.Wi * 0.4]]); }
        },
      },
      { code: 'K5', name: 'Rear window', path: [P(141, 82.5), P(152, 70)], paint: 'glass', glass: (p) => (win ? [roundRect(p.a0 + 3.2, 7 * k, p.a1 - 3, p.Wi - 7 * k, 2.5)] : []) },
      {
        code: 'K6', name: 'Engine lid', path: C([[152, 70], [163, 63.5], [174, 56], [184, 47.5], [191, 39], [194, 31]]),
        detail: (p) => {
          if (!det) return;
          // louvres: rows of slats on the lid
          const a0 = p.aAtS(158 * k) ?? p.a0 + 3;
          for (let i = 0; i < 7; i++) p.line([[a0 + i * 1.9 * k, -p.Wi * 0.28], [a0 + i * 1.9 * k, p.Wi * 0.28]]);
          const aL0 = p.aAtS(156 * k) ?? p.a0 + 2, aL1 = p.aAtS(190 * k) ?? p.a1 - 3;
          p.line([[aL0, p.Wi * 0.36], [aL1, p.Wi * 0.3], [aL1, -p.Wi * 0.3], [aL0, -p.Wi * 0.36], [aL0, p.Wi * 0.36]]);
        },
      },
      { code: 'K7', name: 'Tail panel', path: [P(194, 31), P(195, 17)] },
    ],
    bottom: [P(195, 17), P(182, 14.5), P(16, 14.5), P(3, 17)],
    axles: [{ s: sF, r, style: 'chrome', arch: 1.8 * k, cap: 0.5 }, { s: sR, r, style: 'chrome', arch: 1.8 * k, cap: 0.5 }],
    windows: win ? [
      [P(62, 59), P(72, 78), P(108, 84.5), P(108, 59)],
      [P(112, 59), P(112, 84.5), P(138, 82), P(146, 72), P(146, 59)],
    ] : [],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();
  if (opt.interior !== false) {
    const sd = 62 * k;
    const top = Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 26 * k);
    const d = b.dashboard({ s: sd, top, yd: Wi / 4, wheelR: 7.6 * k, column: 16 * k, detail: false });
    if (det) {
      // the single dial in front of the driver, the painted dash strip
      d.ring(Wi / 4, top - 7.5 * k, 4 * k); d.ring(Wi / 4, top - 7.5 * k, 2.8 * k);
      d.line([[-Wi * 0.46, top - 13 * k], [Wi * 0.46, top - 13 * k]]);
    }
    const zc = zf + t + 9 * k;
    for (const [i, y] of [Wi / 4 + 0.3, -Wi / 4 - 0.3].entries()) b.seat({ sf: 84 * k, sb: 100 * k, y, w: Wi / 2 - 1.6, zc, zt: zc + 25 * k, code: i ? 'S4' : 'S1' });
    b.seat({ sf: 112 * k, sb: 128 * k, y: 0, w: Wi - 1, zc: zc - 1 * k, zt: zc + 20 * k, code: 'S7', bench: true });
    b.bulkhead({ s: 52 * k, top: b.innerTop(50 * k, 54 * k) - 0.4, code: 'P2', name: 'Luggage wall', face: 'front' });
    b.bulkhead({ s: 140 * k, top: zf + 18 * k, code: 'P3', name: 'Engine wall', face: 'back' });
  }
  b.shell();

  b.outerSides();
  if (det) {
    // rear-hinged doors, handle at the front edge, the chrome side strip, the sill
    b.sideLine([P(61, 57), P(61, 24), P(64, 18), P(106, 18), P(109, 24), P(109, 57)]);
    b.sideLine([P(61, 57), P(109, 57)]);
    b.sideLine([P(64, 52.5), P(69, 52.5)]);
    b.sideLine([P(8, 41), P(60, 41)]);
    b.sideLine([P(110, 41), P(186, 41)]);
    for (const s of [104, 106.5]) b.sideLine([P(s, 24), P(s, 22)]);
    b.sideLine([P(16, 16.4), P(182, 16.4)]);
    // engine air slots on the rear quarters
    for (let i = 0; i < 5; i++) b.sideLine([P(150 + i * 2.2, 50), P(150 + i * 2.2, 56)]);
  }
  // headlamps and indicators on the front panel corners
  const fp = b.panel('K1');
  const al = fp.aAtZ(29.5 * k);
  if (al !== null) for (const y of [Wi / 2 - 6.4 * k, -(Wi / 2 - 6.4 * k)]) b.lamp(fp, al, y, 5.2 * k, { code: 'L1', rings: 2 });
  const ai = fp.aAtZ(28 * k);
  if (ai !== null) for (const y of [Wi / 2 - 16 * k, -(Wi / 2 - 16 * k)]) b.lamp(fp, ai, y, 2.2 * k, { code: 'L4', name: 'Indicator' });
  // the back: tail lamps either side, number plate
  const tp = b.panel('K7');
  const a0 = tp.aAtZ(30 * k) ?? tp.a0 + 1, a1 = tp.aAtZ(25.5 * k) ?? tp.a1 - 1;
  for (const y of [Wi / 2 - 5 * k, -(Wi / 2 - 5 * k)]) b.plaque(tp, [[a0, y - 3 * k], [a0, y + 3 * k], [a1, y + 3 * k], [a1, y - 3 * k]], { code: 'D4', name: 'Tail lamp', paint: 'red', lines: [[[(a0 + a1) / 2, y - 2.6 * k], [(a0 + a1) / 2, y + 2.6 * k]]] });
  b.plaque(tp, [[a0, -10 * k], [a0, 10 * k], [a1, 10 * k], [a1, -10 * k]], { code: 'D6', name: 'Number plate', paint: 'lamp' });
  b.bumper('front', { z: 20.5 * k, depth: 3.6 * k, over: 1 * k, code: 'U1', riders: 0 });
  b.bumper('rear', { z: 21.5 * k, depth: 3.6 * k, over: 1 * k, code: 'U2', riders: 0 });
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 66 * k, code: 'D7', name: 'Door mirror', prof: [[0, 54.4 * k], [0, 57.2 * k], [3.6 * k, 58 * k], [5 * k, 61 * k], [8.2 * k, 61 * k], [8.2 * k, 57.6 * k], [5.4 * k, 57.6 * k], [3.6 * k, 55.6 * k], [1.8 * k, 54.4 * k]] });
  }
  const ae = tp.aAtZ(17.8 * k);
  if (ae !== null) {
    const y = -Wi * 0.32, F = tp.surface(ae, y), sq = t - 0.08;
    tp.part.sub(rect(ae - sq / 2, Wi / 2 - y - sq / 2, ae + sq / 2, Wi / 2 - y + sq / 2));
    b.peg([F.o[0] - F.n[0] * t, F.o[1], F.o[2] - F.n[2] * t], F.n, F.u, t + 5 * k, 12, 'X8', 'Exhaust pipe');
  }
  return kit;
}

export const piccola: CarModel = {
  id: 'piccola',
  name: 'Piccola 500',
  style: 'Italian microcar',
  sizeLabel: 'Length',
  defaultSize: 200,
  minSize: () => 160,
  maxSize: (sheet, m) => maxLength('piccola', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.46 * L, 0.45 * L],
  build,
  paint: { groups: paintGroups({ body: '#e9d9a8', roof: '#3b3a38', trim: '#d9dcdf', tyre: '#262422', inside: '#8c2f2b', lamp: '#f6f1de' }), of: paintOf },
};

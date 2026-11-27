// Black Cab: the classic city taxi, from its real proportions (4.58 m long, 2.81 m wheelbase,
// 15 inch wheels) at 200 mm. Tall roof with the lit sign, upright chrome grille, headlamps in pods
// on the separate front wings, rear wings, rear-hinged back doors, a partition with its glass
// behind the driver, the driver's seat on the right and a luggage platform beside it.
import { Kit } from '../geom/kit';
import { circle, offsetShapes, solid, diffShapes, rect } from '../geom/poly';
import { textLines } from '../geom/font';
import { frame } from '../geom/vec';
import { Body, gripHole } from './body';
import { COMMON_OPTIONS, REF, maxLength, paintGroups, paintOf, roundRect, smooth } from './common';
import type { BuildArgs, CarModel, Poly, Pt } from '../types';

function build({ t, kerf, size, opt, joints = true }: BuildArgs) {
  const kit = new Kit({ t, kerf, joints });
  const k = size / REF;
  const P = (s: number, z: number): Pt => [s * k, z * k];
  const C = (pts: [number, number][], n = 8) => smooth(pts.map(([s, z]) => P(s, z)), n);
  const det = opt.details !== false, win = opt.windows !== false;
  const r = 14.8 * k, W = 68 * k;
  const sF = 36 * k, sR = 159 * k;

  const b = new Body(kit, {
    L: size, W,
    panels: [
      { code: 'K1', name: 'Front apron', path: [P(5, 14), P(4, 27)] },
      { code: 'K2', name: 'Grille panel', path: [P(4, 27), P(5, 44)] },
      {
        code: 'K3', name: 'Bonnet', path: C([[5, 44], [8, 46.4], [20, 47.6], [40, 48.6], [57, 49.4]]),
        detail: (p) => {
          if (!det) return;
          p.line([[p.a0 + 6 * k, 0], [p.a1 - 3 * k, 0]]);
          for (const y of [p.Wi * 0.3, -p.Wi * 0.05]) p.line([[p.a1 - 2 * k, y], [p.a1 - 5 * k, y - p.Wi * 0.22]]);
        },
      },
      { code: 'K4', name: 'Windscreen', path: [P(57, 49.4), P(68, 69)], paint: 'glass', glass: (p) => (win ? [roundRect(p.a0 + 3.4, 3.4, p.a1 - 3.2, p.Wi / 2 - 1.4, 2.4), roundRect(p.a0 + 3.4, p.Wi / 2 + 1.4, p.a1 - 3.2, p.Wi - 3.4, 2.4)] : []) },
      { code: 'K5', name: 'Roof front', paint: 'roof', path: C([[68, 69], [72, 73], [79, 75.4], [88, 76]]) },
      { code: 'K6', name: 'Roof', paint: 'roof', path: [P(88, 76), P(150, 76)] },
      { code: 'K7', name: 'Roof rear', paint: 'roof', path: C([[150, 76], [160, 75], [168, 71.6], [173, 67]]) },
      { code: 'K8', name: 'Rear window', paint: 'glass', path: [P(173, 67), P(182, 53.6)], glass: (p) => (win ? [roundRect(p.a0 + 3.2, 8 * k, p.a1 - 3, p.Wi - 8 * k, 2.4)] : []) },
      {
        code: 'K9', name: 'Boot lid', path: C([[182, 53.6], [189, 49], [194, 43], [197, 36], [198, 30]]),
        detail: (p) => {
          if (!det) return;
          const ah = p.aAtZ(40 * k);
          if (ah !== null) p.line([[ah, 3 * k], [ah, -3 * k]]);
        },
      },
      { code: 'K10', name: 'Tail panel', path: [P(198, 30), P(197, 15)] },
    ],
    bottom: [P(197, 15), P(184, 13.5), P(18, 13.5), P(5, 14)],
    axles: [{ s: sF, r, style: 'chrome', arch: 2.2 * k, cap: 0.56 }, { s: sR, r, style: 'chrome', arch: 2.2 * k, cap: 0.56 }],
    windows: win ? [
      [P(60, 51.5), P(68, 67), P(92, 72), P(92, 51.5)],
      [P(96, 51.5), P(96, 73), P(128, 73), P(128, 51.5)],
      [P(132, 51.5), P(132, 73), P(158, 73), P(170, 66), P(174, 51.5)],
    ] : [],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();
  if (opt.interior !== false) {
    const sd = 60 * k;
    b.dashboard({ s: sd, top: Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 24 * k), yd: -Wi / 4, wheelR: 7.4 * k, column: 12 * k, detail: det });
    const zc = zf + t + 9 * k;
    // the driver's seat on the right (the luggage space beside it is open)
    b.seat({ sf: 74 * k, sb: 88 * k, y: -Wi / 4 - 0.3, w: Wi / 2 - 1.4, zc, zt: zc + 22 * k, code: 'S1' });
    // the partition with its sliding glass, the rear bench
    const ps = 100 * k, top = b.innerTop(ps - 2.5, ps + 2.5) - 0.6;
    const pz0 = zf + t + 24 * k;
    b.bulkhead({ s: ps, top, code: 'P2', name: 'Partition', face: 'back', holes: win ? [[[-Wi / 2 + 4 * k, pz0], [Wi / 2 - 4 * k, pz0], [Wi / 2 - 4 * k, top - 4 * k], [-Wi / 2 + 4 * k, top - 4 * k]]] : [] });
    b.seat({ sf: 128 * k, sb: 146 * k, y: 0, w: Wi - 1, zc, zt: zc + 23 * k, code: 'S4', bench: true });
    b.bulkhead({ s: 168 * k, top: zf + 18 * k, code: 'P3', name: 'Boot wall', face: 'back' });
  }
  b.shell();
  b.outerSides();
  // separate front and rear wings
  const frontWing: Poly = [P(12.6, 14.5), ...C([[12.6, 22], [13.2, 33], [15.5, 41.5], [22, 46.2], [36, 47.4], [50, 45.6], [60, 38], [65, 28], [67, 18]], 8), P(67, 14.5)];
  const rearWing: Poly = [P(126, 14.5), ...C([[126, 18], [129, 28], [136, 37.6], [148, 42.2], [162, 42.4], [176, 39], [188, 33], [195, 25], [196, 16.5]], 8), P(196, 14.5)];
  const wings = [b.sideLayer([frontWing], { code: 'B5', name: 'Front wing' }), b.sideLayer([rearWing], { code: 'B7', name: 'Rear wing' })];
  if (det) {
    [frontWing, rearWing].forEach((f, i) => {
      let sh = solid([f]);
      for (const a of b.o.axles) sh = diffShapes(sh, b.arch(a, 1.3));
      for (const s2 of offsetShapes(sh, -1.3 * k)) b.layerLine(wings[i], [...s2.outer, s2.outer[0]]);
    });
    // front doors, rear-hinged back doors, handles, the sill
    b.sideLine([P(59.5, 49.6), P(59.5, 18), P(94, 18), P(94, 49.6)]);
    b.sideLine([P(94, 49.6), P(94, 18), P(130, 18), P(130, 49.6)]);
    b.sideLine([P(88, 45.6), P(92.4, 45.6)]);
    b.sideLine([P(96, 45.6), P(100.4, 45.6)]);
    b.sideLine([P(18, 15.6), P(184, 15.6)]);
    b.sideLine([P(58, 49.6), P(176, 49.6)]);
  }
  // headlamps in pods on the front of the wings
  const sl = 9 * k, zl = 39 * k, rl = 5 * k, out = 6.4 * k;
  for (const side of [1, -1] as const) {
    const prof = solid([circle(out, zl, rl + 0.6, 40), rect(0, 30.5 * k, out, zl), rect(0, 30.5 * k, 3, zl + rl * 0.6)])[0].outer;
    const pod = b.sidePost(side, { s: sl, prof, code: 'D3', name: 'Lamp pod', paint: 'body', step: 9, layer: 1 });
    const sq = gripHole(t);
    pod.sub(rect(out - sq / 2, zl - sq / 2, out + sq / 2, zl + sq / 2));
    b.lampAt({ o: [size / 2 - sl + t / 2, side * (W / 2 + t + out), zl], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, rl, { code: 'L1', rings: 2 });
  }
  // the upright chrome grille with its vertical bars, and the badge over it
  const gp = b.panel('K2');
  const g0 = gp.aAtZ(29 * k), g1 = gp.aAtZ(42.5 * k);
  if (g0 !== null && g1 !== null) {
    const gw = 13 * k;
    const holes: [number, number][][] = [];
    for (let y = -gw + 2.4; y + 1.2 < gw - 2.2; y += 2.6) holes.push([[g0 + 2, y], [g1 - 2.2, y], [g1 - 2.2, y + 1.2], [g0 + 2, y + 1.2]]);
    b.plaque(gp, [[g0, -gw], [g0, gw], [g1 - 1.5, gw], [g1, gw - 1.5], [g1, -gw + 1.5], [g1 - 1.5, -gw]], { code: 'D2', name: 'Grille', holes });
  }
  const ap = b.panel('K1');
  const ai = ap.aAtZ(24.6 * k);
  if (ai !== null) for (const y of [Wi / 2 - 6 * k, -(Wi / 2 - 6 * k)]) b.lamp(ap, ai, y, 2.4 * k, { code: 'L4', name: 'Indicator' });
  // back: tail lamps on the tail panel, number plate
  const tp = b.panel('K10');
  const t0 = tp.aAtZ(28.5 * k) ?? tp.a0 + 1, t1 = tp.aAtZ(24 * k) ?? tp.a0 + 4;
  for (const y of [Wi / 2 - 4 * k, -(Wi / 2 - 4 * k)]) b.plaque(tp, [[t0, y - 3 * k], [t0, y + 3 * k], [t1, y + 3 * k], [t1, y - 3 * k]], { code: 'D4', name: 'Tail lamp', paint: 'red' });
  b.plaque(tp, [[t0, -9 * k], [t0, 9 * k], [t1, 9 * k], [t1, -9 * k]], { code: 'D6', name: 'Number plate', paint: 'lamp' });
  b.bumper('front', { z: 18.5 * k, depth: 4 * k, over: 1.5 * k, code: 'U1', riders: 2, riderH: 8 * k });
  b.bumper('rear', { z: 19 * k, depth: 4 * k, over: 1.5 * k, code: 'U2', riders: 2, riderH: 7 * k });
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 62 * k, code: 'D7', name: 'Door mirror', layer: 1, prof: [[0, 46 * k], [0, 48.8 * k], [3.6 * k, 49.6 * k], [5.2 * k, 52.6 * k], [8.6 * k, 52.6 * k], [8.6 * k, 49.2 * k], [5.6 * k, 49.2 * k], [3.8 * k, 47.2 * k], [1.8 * k, 46 * k]] });
  }
  // the roof sign: a lit box standing on the roof with two tabs, TAXI on both faces
  const roof = b.panel('K6');
  const zr = roof.at(roof.a0)[1], ss = 106 * k, sw = 22 * k, sh = 6.5 * k;
  for (const face of [1, -1]) {
    const s0 = ss + (face > 0 ? -t / 2 - 1.6 * k : t / 2 + 1.6 * k);
    const fr = face > 0 ? frame([size / 2 - s0 - t / 2, -sw / 2, zr], [0, 1, 0], [0, 0, 1]) : frame([size / 2 - s0 + t / 2, sw / 2, zr], [0, -1, 0], [0, 0, 1]);
    const sg = kit.part({ code: 'D8', name: 'Roof sign', step: 12, frame: fr, outline: [[0, 0], [sw, 0], [sw, sh], [0, sh]], tags: { paint: 'lamp' } });
    kit.tabs(sg, [0, 0], [sw, 0], [0.25, 0.75], 3.4, roof.part);
    if (det) for (const l of textLines('TAXI', sw / 2, sh * 0.32, sh * 0.42)) sg.engrave(l);
  }
  // the sign's two end plates hold the faces apart: tabbed into the roof
  for (const yy of [sw / 2 - t, -sw / 2]) {
    const len = 3.2 * k - 0.1;
    const fr = frame([size / 2 - ss + len / 2, yy, zr], [-1, 0, 0], [0, 0, 1]);
    const e = kit.part({ code: 'D9', name: 'Roof sign end', step: 12, frame: fr, outline: [[0, 0], [len, 0], [len, sh - 0.8], [0, sh - 0.8]], tags: { paint: 'lamp' } });
    kit.tabs(e, [0, 0], [len, 0], [0.5], Math.min(2.2, len - 0.6), roof.part);
  }
  return kit;
}

export const cab: CarModel = {
  id: 'cab',
  name: 'Black Cab',
  style: 'Classic city taxi',
  sizeLabel: 'Length',
  defaultSize: 210,
  minSize: () => 170,
  maxSize: (sheet, m) => maxLength('cab', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.39 * L, 0.39 * L],
  build,
  paint: { groups: paintGroups({ body: '#1f1e1d', trim: '#d9dcdf', tyre: '#1a1918', inside: '#5b5148', lamp: '#f3d98a' }), of: paintOf },
};

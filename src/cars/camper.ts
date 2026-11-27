// Camper Van: the split-windscreen bus of the fifties and sixties, from its real proportions
// (4.28 m long, 2.40 m wheelbase, 15 inch wheels) at 200 mm. Two-tone body with the V on the nose,
// split windscreen, round headlamps either side of the round badge, a row of side windows, cargo
// doors, a louvred engine lid at the back, a roof rack, whitewall wheels and three bench seats.
import { Kit } from '../geom/kit';
import { rect } from '../geom/poly';
import { frame } from '../geom/vec';
import { Body } from './body';
import { COMMON_OPTIONS, REF, maxLength, paintGroups, paintOf, roundRect, smooth } from './common';
import type { BuildArgs, CarModel, Pt } from '../types';

function build({ t, kerf, size, opt, joints = true }: BuildArgs) {
  const kit = new Kit({ t, kerf, joints });
  const k = size / REF;
  const P = (s: number, z: number): Pt => [s * k, z * k];
  const C = (pts: [number, number][], n = 8) => smooth(pts.map(([s, z]) => P(s, z)), n);
  const det = opt.details !== false, win = opt.windows !== false;
  const r = 15.5 * k, W = 76 * k;
  const sF = 33 * k, sR = 145 * k;
  const belt = 48 * k;

  const b = new Body(kit, {
    L: size, W,
    panels: [
      {
        code: 'K1', name: 'Front panel', path: [P(2.2, 14), P(0.5, 47)],
        detail: (p) => {
          if (!det) return;
          // the V of the two-tone paint and the badge's ring
          const aV = p.aAtZ(44 * k) ?? p.a1 - 2, aB = p.aAtZ(23 * k) ?? p.a0 + 8;
          p.line([[aV, p.Wi / 2 - 1], [aB, 0], [aV, -p.Wi / 2 + 1]]);
          p.line([[aV - 1.6 * k, p.Wi / 2 - 1], [aB - 1.6 * k, 0], [aV - 1.6 * k, -p.Wi / 2 + 1]]);
        },
      },
      {
        code: 'K2', name: 'Windscreen', path: [P(0.5, 47), P(3.2, 72)], paint: 'roof',
        glass: (p) => (win ? [roundRect(p.a0 + 3.6, 3.6, p.a1 - 3.2, p.Wi / 2 - 1.6, 2.6), roundRect(p.a0 + 3.6, p.Wi / 2 + 1.6, p.a1 - 3.2, p.Wi - 3.6, 2.6)] : []),
        detail: (p) => { if (det) for (const y of [p.Wi * 0.4, -p.Wi * 0.08]) p.line([[p.a0 + 3, y], [p.a0 + 3 + 9 * k, y - p.Wi * 0.08]]); },
      },
      { code: 'K3', name: 'Roof front', paint: 'roof', path: C([[3.2, 72], [5.4, 79.6], [10.5, 85], [18, 87.8], [26, 88.4]]) },
      { code: 'K4', name: 'Roof', paint: 'roof', path: [P(26, 88.4), P(174, 88.4)], detail: (p) => { if (det) for (let a = p.a0 + 8 * k; a < p.a1 - 4; a += 12 * k) p.line([[a, p.Wi * 0.44], [a, -p.Wi * 0.44]]); } },
      { code: 'K5', name: 'Roof rear', paint: 'roof', path: C([[174, 88.4], [184, 87.6], [192, 84.4], [196.6, 78.6], [198.6, 70]]) },
      { code: 'K6', name: 'Rear window panel', path: [P(198.6, 70), P(199.4, 48)], paint: 'roof', glass: (p) => (win ? [roundRect(p.a0 + 4, 10 * k, p.a1 - 4, p.Wi - 10 * k, 2.6)] : []) },
      {
        code: 'K7', name: 'Engine lid', path: [P(199.4, 48), P(199.6, 27)],
        detail: (p) => {
          if (!det) return;
          const a0 = p.a0 + 3, a1 = p.a1 - 3;
          p.line([[a0, p.Wi * 0.36], [a1, p.Wi * 0.36], [a1, -p.Wi * 0.36], [a0, -p.Wi * 0.36], [a0, p.Wi * 0.36]]);
          p.line([[a0 + 1.5, 3 * k], [a0 + 1.5, -3 * k]]);
        },
      },
      { code: 'K8', name: 'Rear valance', path: [P(199.6, 27), P(197.4, 13)] },
    ],
    bottom: [P(197.4, 13), P(185, 12), P(14, 12), P(2.2, 14)],
    axles: [{ s: sF, r, style: 'whitewall', arch: 2.2 * k, cap: 0.6 }, { s: sR, r, style: 'whitewall', arch: 2.2 * k, cap: 0.6 }],
    windows: win ? [
      [P(5, 50.5), P(5, 85), P(33.5, 85), P(33.5, 50.5)],
      ...[[38, 70], [74, 106], [110, 142], [146, 176]].map(([s0, s1]) => [P(s0, 50.5), P(s0, 85), P(s1, 85), P(s1, 50.5)]),
      [P(180, 50.5), P(180, 85), P(188, 83), P(194, 76), P(195, 50.5)],
    ] : [],
    belt: [P(-5, belt / k), P(205, belt / k)],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();
  if (opt.interior !== false) {
    const sd = 9 * k;
    b.dashboard({ s: sd, top: Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 28 * k), yd: Wi / 4, wheelR: 9 * k, column: 13 * k, detail: det });
    const zc = zf + t + 10 * k;
    const zcF = Math.max(zc, 2 * r + t + 1.5);
    b.seat({ sf: 23 * k, sb: 40 * k, y: 0, w: Wi - 1, zc: zcF, zt: zcF + 25 * k, code: 'S1', bench: true });
    b.seat({ sf: 78 * k, sb: 95 * k, y: 0, w: Wi - 1, zc, zt: zc + 26 * k, code: 'S4', bench: true });
    b.seat({ sf: 126 * k, sb: 143 * k, y: 0, w: Wi - 1, zc, zt: zc + 26 * k, code: 'S7', bench: true });
    b.bulkhead({ s: 172 * k, top: zf + 20 * k, code: 'P2', name: 'Engine wall', face: 'back' });
  }
  b.shell();
  b.outerSides();
  b.upperSides();
  if (det) {
    // cab door with its handle, the belt moulding, the cargo doors (right side), the engine
    // louvres at the back corners, the swage line
    b.sideLine([P(4.5, belt / k - 0.2), P(4.5, 17), P(34, 17), P(34, belt / k - 0.2)]);
    b.sideLine([P(28, 44), P(32.5, 44)]);
    b.sideLine([P(2, belt / k - 1.6), P(198, belt / k - 1.6)]);
    b.sideLine([P(40, 31), P(124, 31)]);
    for (let i = 0; i < 7; i++) b.sideLine([P(178 + i * 2.1, 53), P(178 + i * 2.1, 60)], false);
    const R = b.outerR!;
    const cargo = [[38, 72], [72, 106]];
    for (const [s0, s1] of cargo) R.engrave(b.mirror(-1, [P(s0, belt / k - 0.4), P(s0, 15), P(s1, 15), P(s1, belt / k - 0.4)]));
    R.engrave(b.mirror(-1, [P(67, 41), P(67, 37)]));
    R.engrave(b.mirror(-1, [P(77, 41), P(77, 37)]));
  }
  // ----- the nose: headlamps, badge, indicators -----
  const fp = b.panel('K1');
  const al = fp.aAtZ(36.4 * k);
  if (al !== null) for (const y of [Wi / 2 - 7 * k, -(Wi / 2 - 7 * k)]) b.lamp(fp, al, y, 5 * k, { code: 'L1', rings: 2 });
  const ab = fp.aAtZ(31 * k);
  if (ab !== null) {
    const bR = 6.8 * k;
    b.plaque(fp, Array.from({ length: 40 }, (_, i): [number, number] => [ab + bR * Math.cos((i / 40) * Math.PI * 2), bR * Math.sin((i / 40) * Math.PI * 2)]), {
      code: 'D2', name: 'Badge', lines: [Array.from({ length: 33 }, (_, i): [number, number] => [ab + (bR - 1.1) * Math.cos((i / 32) * Math.PI * 2), (bR - 1.1) * Math.sin((i / 32) * Math.PI * 2)])],
    });
  }
  const ai = fp.aAtZ(44.2 * k);
  if (ai !== null) for (const y of [Wi / 2 - 6 * k, -(Wi / 2 - 6 * k)]) b.lamp(fp, ai, y, 2 * k, { code: 'L4', name: 'Indicator' });
  // ----- the back: tail lamps and number plate -----
  const ev = b.panel('K7');
  const t0 = ev.aAtZ(46 * k) ?? ev.a0 + 1, t1 = ev.aAtZ(40 * k) ?? ev.a0 + 6;
  for (const y of [Wi / 2 - 4 * k, -(Wi / 2 - 4 * k)]) b.plaque(ev, [[t0, y - 2.6 * k], [t0, y + 2.6 * k], [t1, y + 2.6 * k], [t1, y - 2.6 * k]], { code: 'D4', name: 'Tail lamp', paint: 'red' });
  const n0 = ev.aAtZ(36 * k) ?? ev.a0 + 8, n1 = ev.aAtZ(30 * k) ?? ev.a1 - 2;
  b.plaque(ev, [[n0, -9 * k], [n0, 9 * k], [n1, 9 * k], [n1, -9 * k]], { code: 'D6', name: 'Number plate', paint: 'lamp' });
  b.bumper('front', { z: 16.5 * k, depth: 4.4 * k, over: 1 * k, code: 'U1', riders: 2, riderH: 9 * k });
  b.bumper('rear', { z: 17.5 * k, depth: 4.4 * k, over: 1 * k, code: 'U2', riders: 2, riderH: 8 * k });
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 6.5 * k, code: 'D7', name: 'Door mirror', prof: [[0, belt - 3.4 * k], [0, belt - 0.6 * k], [5 * k, belt + 2 * k], [5 * k, belt + 8 * k], [8.4 * k, belt + 8 * k], [8.4 * k, belt + 2.6 * k], [6.2 * k, belt + 0.6 * k], [3 * k, belt - 3.4 * k]] });
  }
  // ----- roof rack: two rails on the roof, four bars lapped across them -----
  const roof = b.panel('K4');
  const rs0 = 42 * k, rs1 = 160 * k, rh = 6 * k, ry = Wi / 2 - 5 * k;
  const zr = roof.at(roof.a0)[1];
  const rails = ([1, -1] as const).map((side) => {
    const y0 = side * ry;
    // local x = s - rs0, along the car; the rail spans y0 - t/2 .. y0 + t/2
    const fr = frame([size / 2 - rs0, y0 - t / 2, zr], [-1, 0, 0], [0, 0, 1]);
    const len = rs1 - rs0;
    const outline: Pt[] = [[0, 0], [len, 0], [len, rh], [0, rh]];
    const p = kit.part({ code: 'D8', name: 'Roof rack rail', step: 12, frame: fr, outline, tags: { paint: 'trim' } });
    // windows in the rail between the posts
    for (let i = 0; i < 6; i++) { const x0 = 3 * k + (i * (len - 6 * k)) / 6, x1 = x0 + (len - 6 * k) / 6 - 3 * k; p.sub(rect(x0 + 1.5 * k, 1.4 * k, x1 + 1.5 * k, rh - 1.6 * k)); }
    kit.tabs(p, [0, 0], [len, 0], [0.06, 0.5, 0.94], 4, roof.part);
    return p;
  });
  for (let i = 0; i < 4; i++) {
    const s = rs0 + 8 * k + (i * (rs1 - rs0 - 16 * k)) / 3;
    const bw = 2 * ry + 6 * k;
    const bar = kit.part({ code: 'D9', name: 'Roof rack bar', step: 12, frame: frame([size / 2 - s - t / 2, -bw / 2, zr], [0, 1, 0], [0, 0, 1]), outline: [[0, 1.6 * k], [bw, 1.6 * k], [bw, rh], [0, rh]], tags: { paint: 'trim' } });
    for (const rail of rails) kit.crossLap(bar, rail, zr + rh / 2 + 0.6 * k);
  }
  return kit;
}

export const camper: CarModel = {
  id: 'camper',
  name: 'Camper Van',
  style: 'Sixties split-window bus',
  sizeLabel: 'Length',
  defaultSize: 200,
  minSize: () => 170,
  maxSize: (sheet, m) => maxLength('camper', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.44 * L, 0.48 * L],
  build,
  paint: { groups: paintGroups({ body: '#5f8f86', roof: '#f1ede2', glass: '#f1ede2', trim: '#d9dcdf', tyre: '#262422', inside: '#a58a64', lamp: '#f6f1de' }), of: paintOf },
};

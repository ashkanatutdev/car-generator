// Muscle Coupe: the American sixties fastback, from its real proportions (4.61 m long, 2.74 m
// wheelbase, 14 inch wheels) at 200 mm. Long flat bonnet with a scoop and twin stripes, a
// shark-nose grille with the headlamps set in it, the fastback glass running to a short deck
// with a kick, triple tail lamps, side scoops, blade bumpers, five-spoke wheels.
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
  const r = 14.6 * k, W = 68 * k;
  const sF = 38 * k, sR = 157 * k;
  const stripes = (p: { line: (pts: [number, number][]) => void; a0: number; a1: number }, a0: number, a1: number) => {
    for (const y of [2.2, 5.4, -2.2, -5.4]) p.line([[a0, y * k], [a1, y * k]]);
  };

  const b = new Body(kit, {
    L: size, W,
    panels: [
      { code: 'K1', name: 'Grille panel', path: [P(2, 13), P(0.4, 31)] },
      { code: 'K2', name: 'Bonnet nose', path: [P(0.4, 31), P(7, 35.6)], detail: (p) => { if (det) stripes(p, p.a0 + 1, p.a1 - 0.5); } },
      {
        code: 'K3', name: 'Bonnet', path: [P(7, 35.6), P(72, 39.6)],
        detail: (p) => {
          if (!det) return;
          stripes(p, p.a0 + 0.5, p.aAtS(24 * k) ?? p.a0 + 15);
          stripes(p, p.aAtS(46 * k) ?? p.a0 + 40, p.a1 - 0.5);
          for (const y of [p.Wi * 0.3, -p.Wi * 0.02]) p.line([[p.a1 - 1.8 * k, y], [p.a1 - 4.6 * k, y - p.Wi * 0.22]]);
        },
      },
      { code: 'K4', name: 'Windscreen', path: [P(72, 39.6), P(92, 53.6)], paint: 'glass', glass: (p) => (win ? [roundRect(p.a0 + 3.4, 3.4, p.a1 - 3.2, p.Wi - 3.4, 2.4)] : []) },
      { code: 'K5', name: 'Roof', paint: 'roof', path: C([[92, 53.6], [98, 55.8], [106, 56.4], [114, 55.6], [120, 54]]), detail: (p) => { if (det) stripes(p, p.a0 + 1, p.a1 - 1); } },
      { code: 'K6', name: 'Fastback glass', path: [P(120, 54), P(158, 41.6)], paint: 'glass', glass: (p) => (win ? [roundRect(p.a0 + 3.2, 5 * k, p.a1 - 4, p.Wi - 5 * k, 2.4)] : []) },
      { code: 'K7', name: 'Rear deck', path: [P(158, 41.6), P(186, 40.6)], detail: (p) => { if (det) { stripes(p, p.a0 + 1, p.a1 - 1); p.line([[p.a0 + 2, p.Wi * 0.44], [p.a1 - 1, p.Wi * 0.44]]); p.line([[p.a0 + 2, -p.Wi * 0.44], [p.a1 - 1, -p.Wi * 0.44]]); } } },
      { code: 'K8', name: 'Tail panel', path: [P(186, 40.6), P(189, 26)] },
      { code: 'K9', name: 'Rear valance', path: [P(189, 26), P(186, 12)] },
    ],
    bottom: [P(186, 12), P(170, 11), P(20, 11), P(2, 13)],
    axles: [{ s: sF, r, style: 'alloy', arch: 2 * k, cap: 0.3 }, { s: sR, r, style: 'alloy', arch: 2 * k, cap: 0.3 }],
    windows: win ? [
      [P(77, 42), P(92, 52), P(112, 55.2), P(112, 42)],
      [P(115.4, 42), P(115.4, 55), P(127, 52), P(134, 42)],
    ] : [],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();
  if (opt.interior !== false) {
    const sd = 77 * k;
    b.dashboard({ s: sd, top: Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 20 * k), yd: Wi / 4, wheelR: 6.6 * k, column: 13 * k, detail: det });
    const zc = zf + t + 5.5 * k;
    for (const [i, y] of [Wi / 4 + 0.3, -Wi / 4 - 0.3].entries()) b.seat({ sf: 93 * k, sb: 107 * k, y, w: Wi / 2 - 1.4, zc, zt: zc + 19 * k, rake: 0.3, code: i ? 'S4' : 'S1' });
    b.seat({ sf: 117 * k, sb: 130 * k, y: 0, w: Wi - 1, zc: zc - 0.6 * k, zt: zc + 13 * k, rake: 0.35, code: 'S7', bench: true });
    b.bulkhead({ s: 58 * k, top: b.innerTop(56 * k, 60 * k) - 0.4, code: 'P2', name: 'Engine wall', face: 'front' });
    b.bulkhead({ s: 140 * k, top: zf + 12 * k, code: 'P3', name: 'Boot wall', face: 'back' });
  }
  b.shell();
  b.outerSides();
  // wheel-arch lips
  for (const [i, s] of [sF, sR].entries()) {
    const ra = r + 2 * k + 1.3, w = 2.8 * k;
    const arc = (rad: number) => Array.from({ length: 91 }, (_, j): Pt => { const a = Math.PI - (Math.PI * j) / 90; return [s + rad * Math.cos(a), r + rad * Math.sin(a)]; });
    b.sideLayer([[[s - ra - w, r - 3], ...arc(ra + w), [s + ra + w, r - 3], [s + ra - 0.5, r - 3], ...arc(ra - 0.5).reverse(), [s - ra + 0.5, r - 3]]], { code: i ? 'B7' : 'B5', name: 'Arch lip' });
  }
  if (det) {
    // door, handle, the character line, side scoop, rocker stripe, side marker lamps
    b.sideLine([P(76, 40.5), P(76, 13), P(113, 13), P(114, 40.5)]);
    b.sideLine([P(106, 37.5), P(111, 37.5)]);
    b.sideLine([P(6, 33.5), P(126, 34.5), P(140, 35.4), P(175, 36.6), P(186, 37.2)]);
    b.sideLine([P(120, 33.5), P(130, 27), P(134, 22), P(130, 22), P(126, 26), P(120, 30)]);
    b.sideLine([P(52, 16), P(150, 16)]);
    b.sideLine([P(52, 14.4), P(150, 14.4)]);
    for (const s of [6, 182]) b.sideLine([P(s, 25), P(s + 3, 25), P(s + 3, 27), P(s, 27), P(s, 25)]);
  }
  // ----- front: grille with the headlamps in it -----
  const gp = b.panel('K1');
  const g0 = gp.aAtZ(17.2 * k), g1 = gp.aAtZ(28 * k);
  if (g0 !== null && g1 !== null) {
    const gw = Wi / 2 - 1.5;
    const holes: [number, number][][] = [];
    for (let a = g0 + 2; a + 1.2 < g1 - 1.8; a += 2.4) for (const [ya, yb] of [[-gw + 14.5 * k, -4 * k], [4 * k, gw - 14.5 * k]]) holes.push([[a, ya], [a, yb], [a + 1.2, yb], [a + 1.2, ya]]);
    const al = (g0 + g1) / 2;
    // the lamps sit in round openings in the grille
    for (const y of [gw - 7 * k, -(gw - 7 * k)]) holes.push(Array.from({ length: 32 }, (_, i): [number, number] => [al + (3.8 * k + 0.6) * Math.cos((i / 32) * Math.PI * 2), y + (3.8 * k + 0.6) * Math.sin((i / 32) * Math.PI * 2)]));
    b.plaque(gp, [[g0, -gw], [g0, gw], [g1, gw], [g1, -gw]], { code: 'D2', name: 'Grille', holes, paint: 'chassis' });
    for (const y of [gw - 7 * k, -(gw - 7 * k)]) {
      // headlamps stand on the grille: pegged through the grille and the panel
      b.lamp(gp, al, y, 3.8 * k, { code: 'L1', rings: 2 });
    }
  }
  // the bonnet scoop: a raised rim glued on the bonnet
  const bn = b.panel('K3');
  const s0 = bn.aAtS(26 * k), s1 = bn.aAtS(44 * k);
  if (s0 !== null && s1 !== null) b.plaque(bn, [[s0, -7 * k], [s0, 7 * k], [s1, 5 * k], [s1, -5 * k]], { code: 'D3', name: 'Bonnet scoop', paint: 'body', holes: [[[s0 + 1.6, -5.4 * k], [s0 + 1.6, 5.4 * k], [s0 + (s1 - s0) * 0.35, 4.8 * k], [s0 + (s1 - s0) * 0.35, -4.8 * k]]] });
  // ----- back: triple tail lamps, fuel cap -----
  const tp = b.panel('K8');
  const t0 = tp.aAtZ(39 * k) ?? tp.a0 + 1, t1 = tp.aAtZ(31 * k) ?? tp.a1 - 2;
  for (const sg of [1, -1]) {
    const yA = sg * (Wi / 2 - 1.5), yB = sg * 10 * k;
    const ys = [0, 1, 2, 3].map((i) => yB + ((yA - yB) * i) / 3);
    b.plaque(tp, [[t0, yB], [t0, yA], [t1, yA], [t1, yB]], { code: 'D4', name: 'Tail lamp', paint: 'red', lines: ys.slice(1, 3).map((y): [number, number][] => [[t0 + 0.6, y], [t1 - 0.6, y]]) });
  }
  const fc = (t0 + t1) / 2;
  b.plaque(tp, Array.from({ length: 24 }, (_, i): [number, number] => [fc + 2.6 * k * Math.cos((i / 24) * Math.PI * 2), 2.6 * k * Math.sin((i / 24) * Math.PI * 2)]), { code: 'D6', name: 'Fuel cap', lines: [[[fc - 1.2 * k, 0], [fc + 1.2 * k, 0]]] });
  b.bumper('front', { z: 13.4 * k, depth: 3.4 * k, over: 1.5 * k, code: 'U1' });
  b.bumper('rear', { z: 21.5 * k, depth: 3.4 * k, over: 1.5 * k, code: 'U2' });
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 80 * k, code: 'D7', name: 'Door mirror', prof: [[0, 37 * k], [0, 39.8 * k], [3.4 * k, 40.6 * k], [5 * k, 43.4 * k], [8.6 * k, 43.4 * k], [8.6 * k, 40.2 * k], [5.6 * k, 40.2 * k], [3.6 * k, 38.2 * k], [1.6 * k, 37 * k]] });
  }
  // twin exhausts under the valance
  const rv = b.panel('K9');
  const ae = rv.aAtZ(15.5 * k);
  if (ae !== null) for (const y of [Wi * 0.3, -Wi * 0.3]) {
    const F = rv.surface(ae, y), sq = t - 0.08;
    rv.part.sub(rect(ae - sq / 2, Wi / 2 - y - sq / 2, ae + sq / 2, Wi / 2 - y + sq / 2));
    b.peg([F.o[0] - F.n[0] * t, F.o[1], F.o[2] - F.n[2] * t], F.n, F.u, t + 5 * k, 12, 'X8', 'Exhaust pipe');
  }
  return kit;
}

export const muscle: CarModel = {
  id: 'muscle',
  name: 'Muscle Coupe',
  style: 'Sixties American fastback',
  sizeLabel: 'Length',
  defaultSize: 220,
  minSize: () => 180,
  maxSize: (sheet, m) => maxLength('muscle', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.4 * L, 0.29 * L],
  build,
  paint: { groups: paintGroups({ body: '#b22b25', trim: '#d9dcdf', tyre: '#232120', inside: '#2b2826', lamp: '#f6f1de' }), of: paintOf },
};

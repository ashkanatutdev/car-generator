// Farm Pickup: the fifties step-side pickup, from its real proportions (4.90 m long, 2.90 m
// wheelbase, 16 inch wheels) at 200 mm. Rounded cab, a big grille with three chrome bars,
// headlamps in pods on the bulbous front fenders, running boards, the open bed with a planked
// floor and stake pockets, step-side rear fenders over the wider rear wheels, a tailgate.
import { Kit } from '../geom/kit';
import { circle, offsetShapes, solid, diffShapes, rect } from '../geom/poly';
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
  const r = 15.5 * k, W = 68 * k;
  const sF = 36 * k, sR = 154 * k;
  const rail = 52 * k;

  const b = new Body(kit, {
    L: size, W,
    panels: [
      { code: 'K1', name: 'Front apron', path: [P(4, 17), P(3, 26)] },
      { code: 'K2', name: 'Grille panel', path: [P(3, 26), P(2.6, 44)] },
      {
        code: 'K3', name: 'Bonnet', path: C([[2.6, 44], [4.6, 48.6], [10, 51.4], [30, 53.4], [55, 55], [70, 56]]),
        detail: (p) => {
          if (!det) return;
          p.line([[p.a0 + 6 * k, 0], [p.a1 - 3 * k, 0]]);
          const ab = p.aAtS(8 * k) ?? p.a0 + 6;
          p.ring(ab, 0, 2.2 * k);
          for (const y of [p.Wi * 0.3, -p.Wi * 0.05]) p.line([[p.a1 - 2 * k, y], [p.a1 - 5 * k, y - p.Wi * 0.22]]);
        },
      },
      { code: 'K4', name: 'Windscreen', path: [P(70, 56), P(77, 72)], paint: 'glass', glass: (p) => (win ? [roundRect(p.a0 + 3.2, 3.4, p.a1 - 3, p.Wi / 2 - 1.3, 2.4), roundRect(p.a0 + 3.2, p.Wi / 2 + 1.3, p.a1 - 3, p.Wi - 3.4, 2.4)] : []) },
      { code: 'K5', name: 'Cab roof', paint: 'roof', path: C([[77, 72], [82, 75.6], [90, 77], [100, 76.4], [106, 73.2], [109, 68]]) },
      { code: 'K6', name: 'Cab back', path: [P(109, 68), P(110, rail / k)], glass: (p) => (win ? [roundRect(p.a0 + 3.4, 12 * k, p.a1 - 3.4, p.Wi - 12 * k, 2.4)] : []) },
      { code: 'O1', name: 'Bed', path: [P(110, rail / k), P(190, rail / k)], open: true },
      {
        code: 'K7', name: 'Tailgate', path: [P(190, rail / k), P(190, 20)],
        detail: (p) => {
          if (!det) return;
          // the pressed panel and the chains to the bed sides
          const a0 = p.a0 + 3.5 * k, a1 = p.a1 - 4 * k;
          p.line([[a0, p.Wi * 0.38], [a1, p.Wi * 0.38], [a1, -p.Wi * 0.38], [a0, -p.Wi * 0.38], [a0, p.Wi * 0.38]]);
          for (const y of [p.Wi * 0.46, -p.Wi * 0.46]) p.line([[p.a0 + 1, y], [p.a0 + 6 * k, y]]);
        },
      },
    ],
    bottom: [P(190, 20), P(182, 8), P(128, 8), P(112, 17), P(4, 17)],
    axles: [{ s: sF, r, style: 'hubcap', arch: 2.2 * k, cap: 0.6 }, { s: sR, r, style: 'hubcap', cap: 0.6, open: true, spacers: 1 }],
    windows: win ? [[P(73, 58.5), P(77, 69.5), P(84, 74), P(104, 74), P(106.5, 69), P(106.5, 58.5)]] : [],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();
  if (opt.interior !== false) {
    const sd = 73 * k;
    b.dashboard({ s: sd, top: Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 26 * k), yd: Wi / 4, wheelR: 8.6 * k, column: 10 * k, detail: det });
    const zc = zf + t + 10 * k;
    b.seat({ sf: 85 * k, sb: 98 * k, y: 0, w: Wi - 1, zc, zt: zc + 24 * k, rake: 0.15, code: 'S1', bench: true });
    b.bulkhead({ s: 54 * k, top: b.innerTop(52 * k, 56 * k) - 0.4, code: 'P2', name: 'Engine wall', face: 'front' });
  }
  // the front wall of the bed, behind the cab
  b.bulkhead({ s: 114.6 * k, top: rail, code: 'P3', name: 'Bed front', face: 'back', paint: 'body' });
  b.shell();
  b.outerSides();
  // the bed floor's planks and its strips, engraved on the floor between the bed front and the tailgate
  if (det) for (let y = -Wi / 2 + 4 * k; y < Wi / 2 - 2 * k; y += 7 * k) b.floor.engrave([b.floorAt(117 * k, y), b.floorAt(187 * k, y)]);
  // bulbous front fenders, the step-side rear fenders over the wide rear wheels, running boards
  const frontFender: Poly = [P(11.5, 13.5), ...C([[11.5, 22], [12.2, 34], [16, 44], [24, 49.6], [36, 51.4], [50, 49.6], [61, 43], [68, 32], [72, 20], [73, 14]], 8), P(73, 13.5)];
  const ff = b.sideLayer([frontFender], { code: 'B5', name: 'Front fender' });
  if (det) {
    let sh = solid([frontFender]);
    for (const a of b.o.axles) if (!a.open) sh = diffShapes(sh, b.arch(a, 1.3));
    for (const s2 of offsetShapes(sh, -1.3 * k)) b.layerLine(ff, [...s2.outer, s2.outer[0]]);
  }
  const rr = r + t + 2.5 + 1.5 * k;
  const guard: Pt[] = [];
  for (let i = 0; i <= 40; i++) { const a = Math.PI - (Math.PI * 0.98 * i) / 40 - 0.01; guard.push([sR + rr * Math.cos(a), r + rr * Math.sin(a) + 1.2 * k]); }
  guard.unshift([sR - rr - 4 * k, r - 2 * k]);
  guard.push([sR + rr + 2 * k, r - 1 * k]);
  // the guards stand on the outer body side: it reaches down round the rear wheel's bearing
  b.mudguard(guard, { width: 2 * t + 9 * k, code: 'G1', name: 'Rear fender', paint: 'body', step: 9 });
  for (const side of [1, -1] as const) {
    const y0 = side * (W / 2 + t), z = 11.5 * k, s0 = 74 * k, s1 = sR - rr - 4.5 * k, wd = t + 5 * k;
    const fr = side > 0 ? frame([size / 2, y0 + wd, z], [-1, 0, 0], [0, -1, 0]) : frame([size / 2, y0, z], [-1, 0, 0], [0, -1, 0]);
    const rb = kit.part({ code: 'D5', name: 'Running board', step: 12, frame: fr, outline: roundRect(s0, 0, s1, wd, 1), tags: { paint: 'chassis' } });
    if (det) for (const f of [0.3, 0.55, 0.8]) rb.engrave([[s0 + 2, wd * f], [s1 - 2, wd * f]]);
    const edge = side > 0 ? wd : 0;
    kit.tabs(rb, side > 0 ? [s1, edge] : [s0, edge], side > 0 ? [s0, edge] : [s1, edge], [0.25, 0.75], 6, side > 0 ? b.outerL! : b.outerR!);
  }
  if (det) {
    // door and handle, stake pockets along the bed rails
    b.sideLine([P(74, 54), P(74, 18), P(107, 18), P(107, 54)]);
    b.sideLine([P(101, 50), P(105.5, 50)]);
    for (const s of [118, 152, 186]) b.sideLine([P(s - 1.4, rail / k - 0.6), P(s - 1.4, rail / k - 4), P(s + 1.4, rail / k - 4), P(s + 1.4, rail / k - 0.6)]);
  }
  // headlamps in pods on the fender noses
  const sl = 8.6 * k, zl = 40 * k, rl = 5 * k, out = 6.8 * k;
  for (const side of [1, -1] as const) {
    const prof = solid([circle(out, zl, rl + 0.6, 40), rect(0, 31 * k, out, zl), rect(0, 31 * k, 3, zl + rl * 0.6)])[0].outer;
    const pod = b.sidePost(side, { s: sl, prof, code: 'D3', name: 'Lamp pod', paint: 'body', step: 9 });
    const sq = gripHole(t);
    pod.sub(rect(out - sq / 2, zl - sq / 2, out + sq / 2, zl + sq / 2));
    b.lampAt({ o: [size / 2 - sl + t / 2, side * (W / 2 + t + out), zl], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, rl, { code: 'L1', rings: 2 });
  }
  // the grille: three chrome bars across a dark opening
  const gp = b.panel('K2');
  const g0 = gp.aAtZ(27.5 * k), g1 = gp.aAtZ(42.4 * k);
  if (g0 !== null && g1 !== null) {
    const gw = Wi / 2 - 2;
    const holes: [number, number][][] = [];
    const n = 3, h = (g1 - g0 - 2.4) / n;
    for (let i = 0; i < n; i++) holes.push([[g0 + 1.2 + i * h + 2.2, -gw + 2.4], [g0 + 1.2 + i * h + 2.2, gw - 2.4], [g0 + 1.2 + (i + 1) * h, gw - 2.4], [g0 + 1.2 + (i + 1) * h, -gw + 2.4]]);
    b.plaque(gp, [[g0, -gw], [g0, gw], [g1, gw], [g1, -gw]], { code: 'D2', name: 'Grille', holes });
  }
  const tg = b.panel('K7');
  const t0 = tg.aAtZ(34 * k) ?? tg.a1 - 16, t1 = tg.aAtZ(28 * k) ?? tg.a1 - 9;
  for (const y of [Wi / 2 - 3.6 * k, -(Wi / 2 - 3.6 * k)]) b.plaque(tg, [[t0, y - 2.6 * k], [t0, y + 2.6 * k], [t1, y + 2.6 * k], [t1, y - 2.6 * k]], { code: 'D4', name: 'Tail lamp', paint: 'red' });
  b.bumper('front', { z: 19 * k, depth: 4.6 * k, over: 3 * k, code: 'U1', riders: 0 });
  b.bumper('rear', { z: 21.5 * k, depth: 4 * k, over: 1 * k, code: 'U2', round: 1 });
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 76 * k, code: 'D7', name: 'Door mirror', prof: [[0, 51 * k], [0, 54 * k], [4.5 * k, 56.5 * k], [4.5 * k, 62 * k], [8 * k, 62 * k], [8 * k, 57 * k], [6 * k, 55 * k], [2.5 * k, 51 * k]] });
  }
  return kit;
}

export const pickup: CarModel = {
  id: 'pickup',
  name: 'Farm Pickup',
  style: 'Fifties step-side pickup',
  sizeLabel: 'Length',
  defaultSize: 210,
  minSize: () => 170,
  maxSize: (sheet, m) => maxLength('pickup', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.44 * L, 0.39 * L],
  build,
  paint: { groups: paintGroups({ body: '#c0582b', trim: '#d9dcdf', tyre: '#232120', inside: '#5c4f43', lamp: '#f6f1de', chassis: '#2f2c29' }), of: paintOf },
};

// Bubble Bug: the round family compact of the fifties and sixties, drawn from its real
// proportions (4.07 m long, 2.40 m wheelbase, 15 inch wheels) at 200 mm.
// Bent bonnet, roof and engine lid; separate fenders standing proud of the body; headlamps in
// pods on the fender noses; running boards; bumpers with overriders; two bucket seats and a bench.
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
  const r = 16 * k;
  const W = 62 * k;
  const sF = 34 * k, sR = 152 * k;

  const b = new Body(kit, {
    L: size, W,
    panels: [
      { code: 'K1', name: 'Front apron', path: [P(7, 15), P(5, 26)] },
      {
        code: 'K2', name: 'Bonnet', path: C([[5, 26], [5.6, 31], [8.5, 36], [15, 40.5], [26, 44], [40, 46.6], [54, 48.2], [66, 49]]),
        detail: (p) => {
          if (!det) return;
          // the centre rib and the handle above the nose
          const a0 = p.a0 + 4 * k, a1 = p.a1 - 3 * k;
          p.line([[a0, 1.2 * k], [a1, 1.2 * k]]);
          p.line([[a0, -1.2 * k], [a1, -1.2 * k]]);
          const ah = p.aAtS(9 * k) ?? p.a0 + 8;
          p.line([[ah - 1.5 * k, 3.5 * k], [ah + 1.5 * k, 3.5 * k], [ah + 1.5 * k, -3.5 * k], [ah - 1.5 * k, -3.5 * k], [ah - 1.5 * k, 3.5 * k]]);
          // wiper arms at the foot of the windscreen
          const aw = p.a1 - 2.2 * k;
          for (const y of [p.Wi * 0.32, -p.Wi * 0.02]) p.line([[aw, y], [aw - 3 * k, y - p.Wi * 0.24]]);
        },
      },
      {
        code: 'K3', name: 'Windscreen', path: [P(66, 49), P(81, 68)], paint: 'glass',
        glass: (p) => (win ? [roundRect(p.a0 + 3.4, 3.6, p.a1 - 3.2, p.Wi - 3.6, 2.4)] : []),
      },
      {
        code: 'K4', name: 'Roof', paint: 'roof', path: C([[81, 68], [89, 71.8], [100, 73.7], [112, 73.2], [124, 70.2], [134, 64.8], [145, 56.6]]),
        glass: (p) => {
          if (!win) return [];
          const aA = p.aAtS(129 * k) ?? p.a1 - 20, aB = p.aAtS(142.5 * k) ?? p.a1 - 4;
          return [roundRect(aA, 6 * k, aB, p.Wi - 6 * k, 3 * k)];
        },
      },
      {
        code: 'K5', name: 'Engine lid', path: C([[145, 56.6], [158, 52.6], [170, 46.4], [180, 38.5], [186.5, 31.5], [189, 28]]),
        detail: (p) => {
          if (!det) return;
          // cooling louvres: four rows of slats over the top of the lid, and the lid's own outline
          const aL = p.aAtS(149 * k) ?? p.a0 + 3;
          for (let i = 0; i < 4; i++) for (const sgn of [-1, 1]) p.line([[aL + i * 1.8 * k, sgn * 2.5 * k], [aL + i * 1.8 * k, sgn * p.Wi * 0.3]]);
          const a0 = p.aAtS(156 * k) ?? p.a0 + 10, a1 = p.aAtS(185 * k) ?? p.a1 - 3;
          p.line([[a0, p.Wi * 0.36], [a1, p.Wi * 0.3], [a1, -p.Wi * 0.3], [a0, -p.Wi * 0.36], [a0, p.Wi * 0.36]]);
          const ah = p.aAtS(181 * k) ?? p.a1 - 6;
          p.line([[ah, 2.5 * k], [ah, -2.5 * k]]);
        },
      },
      {
        code: 'K6', name: 'Tail panel', path: [P(189, 28), P(193, 15)],
        detail: (p) => {
          if (!det) return;
          const am = p.aAtZ(25.2 * k) ?? (p.a0 + p.a1) / 2;
          p.line([[am - 2.2 * k, 9 * k], [am + 2.2 * k, 9 * k], [am + 2.2 * k, -9 * k], [am - 2.2 * k, -9 * k], [am - 2.2 * k, 9 * k]]);
        },
      },
    ],
    axles: [{ s: sF, r, style: 'hubcap', arch: 2.2 * k, cap: 0.62 }, { s: sR, r, style: 'hubcap', arch: 2.2 * k, cap: 0.62 }],
    windows: win ? [
      [P(69, 50.5), P(80, 66), P(95, 72.5), P(107.4, 73.5), P(107.4, 50.5)],
      [P(111.6, 50.5), P(111.6, 74), P(127, 71), P(140, 59), P(143, 50.5)],
    ] : [],
    outer: [rect(60 * k, 9.5 * k, 126 * k, 16 * k)],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();

  // ----- inside -----
  if (opt.interior !== false) {
    b.bulkhead({ s: 52 * k, top: b.innerTop(50 * k, 54 * k) - 0.4, code: 'P2', name: 'Luggage wall', face: 'front' });
    const sd = 70 * k;
    b.dashboard({ s: sd, top: Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 26 * k), yd: Wi / 4, wheelR: 6.4 * k, column: 9 * k, detail: det });
    const zc = zf + t + 9 * k;
    for (const [i, y] of [Wi / 4 + 0.3, -Wi / 4 - 0.3].entries()) b.seat({ sf: 84 * k, sb: 97 * k, y, w: Wi / 2 - 1.4, zc, zt: zc + 21 * k, code: i ? 'S4' : 'S1' });
    b.seat({ sf: 105 * k, sb: 119 * k, y: 0, w: Wi - 1, zc: zc - 1 * k, zt: zc + 17 * k, code: 'S7', bench: true });
    b.bulkhead({ s: 137 * k, top: zf + 22 * k, code: 'P3', name: 'Parcel shelf wall', face: 'back' });
    const ew = b.bulkhead({ s: 172 * k, top: b.innerTop(170 * k, 174 * k) - 0.4, code: 'P4', name: 'Engine wall', face: 'back' });
    if (det) {
      const zc2 = zf + 10 * k;
      ew.ring(0, zc2, 6 * k); ew.ring(0, zc2, 1.8 * k);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ew.line([[Math.cos(a) * 2.4 * k, zc2 + Math.sin(a) * 2.4 * k], [Math.cos(a) * 5.4 * k, zc2 + Math.sin(a) * 5.4 * k]]); }
    }
  }
  b.shell();

  // ----- outer body sides, fenders, running boards -----
  b.outerSides();
  const frontFender: Poly = [...C([[12.5, 23], [13, 31], [16.5, 38.5], [24, 43.2], [34, 44.6], [45, 43.2], [54, 38.6], [60.5, 31], [64, 22], [65.5, 15.4]], 8), P(52, 15.4), P(12.5, 15.4)];
  const rearFender: Poly = [P(121.5, 15.4), ...C([[121.5, 16], [123.5, 24], [128, 33], [137, 40.6], [150, 45], [164, 44.2], [176, 39.6], [185.5, 32], [190.5, 23], [191.5, 16.5]], 8), P(191.5, 15.4)];
  const fenders = [b.sideLayer([frontFender], { code: 'B5', name: 'Front fender' }), b.sideLayer([rearFender], { code: 'B7', name: 'Rear fender' })];
  if (det) {
    // a bead along each fender's edge
    [frontFender, rearFender].forEach((f, i) => {
      let sh = solid([f]);
      for (const a of b.o.axles) sh = diffShapes(sh, b.arch(a, 0.8 + 0.5));
      for (const s2 of offsetShapes(sh, -1.4 * k)) b.layerLine(fenders[i], [...s2.outer, s2.outer[0]]);
    });
    // door, handle, the chrome strip under the windows
    b.sideLine([P(68.5, 49.6), P(68, 30), P(70, 20), P(74, 17.5), P(106, 17.5), P(107.6, 19), P(107.6, 49.6)]);
    b.sideLine([P(100, 45), P(104.5, 45)]);
    b.sideLine([P(100, 43.8), P(104.5, 43.8)]);
    b.sideLine([P(69, 47.6), P(141, 47.6)]);
  }
  // tail lamps on the rear fenders
  b.sideLayer([C([[177, 38.4], [182.5, 39], [186.5, 35.5], [186, 32.4], [181, 33.6], [177.2, 36.2]], 5)], { code: 'B9', name: 'Tail lamp', layer: 2, paint: 'red', archGap: 0 });
  // running boards: a step between the fenders, tabbed into the body sides
  for (const side of [1, -1] as const) {
    const y0 = side * (W / 2 + t), z = 11.8 * k, s0 = 66 * k, s1 = 121 * k, wd = t + 4.5 * k;
    const fr = side > 0 ? frame([size / 2, y0 + wd, z], [-1, 0, 0], [0, -1, 0]) : frame([size / 2, y0, z], [-1, 0, 0], [0, -1, 0]);
    const rb = kit.part({ code: 'D5', name: 'Running board', step: 12, frame: fr, outline: roundRect(s0, 0, s1, wd, 1.2), tags: { paint: 'trim' } });
    if (det) for (const f of [0.3, 0.55, 0.8]) rb.engrave([[s0 + 2, wd * f], [s1 - 2, wd * f]]);
    const edge = side > 0 ? wd : 0;
    kit.tabs(rb, side > 0 ? [s1, edge] : [s0, edge], side > 0 ? [s0, edge] : [s1, edge], [0.25, 0.75], 6, side > 0 ? b.outerL! : b.outerR!);
  }

  // ----- headlamps in pods on the fender noses -----
  const sl = 9.5 * k, zl = 38.5 * k, rl = 4.6 * k, out = 7 * k;
  for (const side of [1, -1] as const) {
    const prof = solid([circle(out, zl, rl + 0.6, 40), rect(0, 29.6 * k, out, zl), rect(0, 29.6 * k, 3, zl + rl * 0.6)])[0].outer;
    const pod = b.sidePost(side, { s: sl, prof, code: 'D3', name: 'Lamp pod', paint: 'body', step: 9 });
    const sq = gripHole(t);
    pod.sub(rect(out - sq / 2, zl - sq / 2, out + sq / 2, zl + sq / 2));
    const y = side * (W / 2 + t + out);
    b.lampAt({ o: [size / 2 - sl + t / 2, y, zl], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, rl, { code: 'L1', rings: 2 });
  }
  // indicator lamps on the bonnet nose
  const nose = b.panel('K2');
  const an = nose.aAtZ(33 * k);
  if (an !== null) for (const y of [Wi / 2 - 5 * k, -Wi / 2 + 5 * k]) b.lamp(nose, an, y, 2.2 * k, { code: 'L4', name: 'Indicator', lens: 'lamp' });

  // ----- bumpers, mirrors, exhaust -----
  b.bumper('front', { z: 18 * k, depth: 4.2 * k, over: 4 * k, code: 'U1', riders: 2, riderH: 9 * k });
  b.bumper('rear', { z: 19 * k, depth: 4.2 * k, over: 4 * k, code: 'U2', riders: 2, riderH: 9 * k });
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 72 * k, code: 'D7', name: 'Door mirror', paint: 'trim', prof: [[0, 46.4 * k], [0, 49.2 * k], [4 * k, 50 * k], [6 * k, 52.6 * k], [9.2 * k, 52.6 * k], [9.2 * k, 49.4 * k], [6.6 * k, 49.4 * k], [4.6 * k, 47.8 * k], [2 * k, 46.4 * k]] });
  }
  // exhaust tail pipes: square pegs through the tail panel, under the bumper
  const tail = b.panel('K6');
  const ae = tail.aAtZ(16.8 * k);
  if (ae !== null) for (const y of [Wi * 0.3, Wi * 0.18]) {
    const F = tail.surface(ae, y), sq = gripHole(t);
    tail.part.sub(rect(ae - sq / 2, Wi / 2 - y - sq / 2, ae + sq / 2, Wi / 2 - y + sq / 2));
    b.peg([F.o[0] - F.n[0] * t, F.o[1], F.o[2] - F.n[2] * t], F.n, F.u, t + 6 * k, 12, 'X8', 'Exhaust pipe');
  }
  return kit;
}

export const bug: CarModel = {
  id: 'bug',
  name: 'Bubble Bug',
  style: 'Classic round compact',
  sizeLabel: 'Length',
  defaultSize: 200,
  minSize: () => 170,
  maxSize: (sheet, m) => maxLength('bug', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.4 * L, 0.37 * L],
  build,
  paint: { groups: paintGroups({ body: '#6f9cc6', trim: '#d9dcdf', tyre: '#262422', inside: '#c8b18a', lamp: '#f6f1de' }), of: paintOf },
};

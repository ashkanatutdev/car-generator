// Trail 4x4: the classic short-wheelbase British off-roader, from its real proportions (3.62 m
// long, 2.23 m wheelbase, 16 inch wheels with tall tyres) at 200 mm. Flat panels everywhere: the
// mesh grille between the headlamps, the bonnet carrying the spare wheel, a two-pane windscreen,
// the hard top with its side windows, a roof rack, external door hinges, a heavy bumper bar,
// steel wheels on big tyres.
import { Kit } from '../geom/kit';
import { rect } from '../geom/poly';
import { frame } from '../geom/vec';
import { Body, gripHole } from './body';
import { wheelArt } from './wheels';
import { COMMON_OPTIONS, REF, maxLength, paintGroups, paintOf, roundRect } from './common';
import type { BuildArgs, CarModel, Pt } from '../types';

function build({ t, kerf, size, opt, joints = true }: BuildArgs) {
  const kit = new Kit({ t, kerf, joints });
  const k = size / REF;
  const P = (s: number, z: number): Pt => [s * k, z * k];
  const det = opt.details !== false, win = opt.windows !== false;
  const r = 20.5 * k, W = 82 * k;
  const sF = 37 * k, sR = 160 * k;
  const belt = 64 * k;

  const b = new Body(kit, {
    L: size, W,
    panels: [
      { code: 'K1', name: 'Front panel', path: [P(5, 22), P(5, 60)] },
      {
        code: 'K2', name: 'Bonnet', path: [P(5, 60), P(62, 63.6)],
        detail: (p) => {
          if (!det) return;
          // the bonnet's pressed ribs and its catches
          for (const y of [p.Wi * 0.42, -p.Wi * 0.42]) p.line([[p.a0 + 2, y], [p.a1 - 2, y]]);
          for (const y of [p.Wi * 0.3, -p.Wi * 0.3]) p.line([[p.a0 + 2, y], [p.a0 + 6 * k, y]]);
        },
      },
      {
        code: 'K3', name: 'Windscreen', path: [P(62, 63.6), P(64.6, 98)], paint: 'glass',
        glass: (p) => (win ? [roundRect(p.a0 + 4, 4, p.a1 - 4, p.Wi / 2 - 1.6, 2), roundRect(p.a0 + 4, p.Wi / 2 + 1.6, p.a1 - 4, p.Wi - 4, 2)] : []),
        detail: (p) => { if (det) for (const y of [p.Wi * 0.36, -p.Wi * 0.14]) p.line([[p.a1 - 1.8, y], [p.a1 - 1.8 - 12 * k, y + p.Wi * 0.05]]); },
      },
      { code: 'K4', name: 'Roof', paint: 'roof', path: [P(64.6, 98), P(195, 98)], detail: (p) => { if (det) for (let a = p.a0 + 6 * k; a < p.a1 - 4; a += 10 * k) p.line([[a, p.Wi * 0.46], [a, -p.Wi * 0.46]]); } },
      {
        code: 'K5', name: 'Rear door', path: [P(195, 98), P(195, 22)],
        glass: (p) => (win ? [roundRect(p.a0 + 4, 9 * k, p.a0 + 20 * k, p.Wi - 9 * k, 2)] : []),
        detail: (p) => {
          if (!det) return;
          // hinges, handle, number plate
          for (const a of [p.a0 + 28 * k, p.a1 - 12 * k]) p.line([[a, -p.Wi / 2 + 2], [a, -p.Wi / 2 + 8 * k], [a + 3 * k, -p.Wi / 2 + 8 * k], [a + 3 * k, -p.Wi / 2 + 2]]);
          p.line([[p.a0 + 26 * k, p.Wi * 0.36], [p.a0 + 26 * k, p.Wi * 0.22]]);
        },
      },
    ],
    bottom: [P(195, 22), P(5, 22)],
    axles: [{ s: sF, r, style: 'steel', arch: 3.2 * k, cap: 0 }, { s: sR, r, style: 'steel', arch: 3.2 * k, cap: 0 }],
    windows: win ? [
      [P(66, 66.5), P(66, 96), P(100, 96), P(100, 66.5)],
      [P(104, 66.5), P(104, 96), P(150, 96), P(150, 66.5)],
      [P(154, 66.5), P(154, 96), P(186, 96), P(186, 66.5)],
    ] : [],
    belt: [P(-5, belt / k), P(205, belt / k)],
    outer: [rect(10 * k, 22 * k, 190 * k, 30 * k)],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();
  if (opt.interior !== false) {
    const sd = 66 * k;
    b.dashboard({ s: sd, top: Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 30 * k), yd: -Wi / 4, wheelR: 8.4 * k, column: 14 * k, detail: det });
    const zc = zf + t + 10 * k;
    for (const [i, y] of [Wi / 4 + 0.3, -Wi / 4 - 0.3].entries()) b.seat({ sf: 86 * k, sb: 102 * k, y, w: Wi / 2 - 1.6, zc, zt: zc + 26 * k, rake: 0.18, code: i ? 'S4' : 'S1' });
    b.seat({ sf: 122 * k, sb: 136 * k, y: 0, w: Wi - 1, zc, zt: zc + 24 * k, rake: 0.18, code: 'S7', bench: true });
    b.bulkhead({ s: 52 * k, top: b.innerTop(50 * k, 54 * k) - 0.4, code: 'P2', name: 'Bulkhead', face: 'front' });
  }
  b.shell();
  b.outerSides();
  b.upperSides();
  if (det) {
    // doors with external hinges and handles, the wings' edge, the sill, the tub's lower edge
    b.sideLine([P(64, belt / k - 0.4), P(64, 31), P(101, 31), P(101, belt / k - 0.4)]);
    for (const z of [38, 56]) b.sideLine([P(64.6, z), P(64.6, z + 4.5), P(67.4, z + 4.5), P(67.4, z), P(64.6, z)]);
    b.sideLine([P(94, 58.5), P(99, 58.5)]);
    b.sideLine([P(6, 58), P(62, 58)]);
    b.sideLine([P(10, 30), P(190, 30)]);
    for (let i = 0; i < 4; i++) b.sideLine([P(20 + i * 3, 52), P(20 + i * 3, 56)]);
  }
  // ----- front: mesh grille, headlamps, side lamps -----
  const fp = b.panel('K1');
  const g0 = fp.aAtZ(30 * k), g1 = fp.aAtZ(54 * k);
  if (g0 !== null && g1 !== null) {
    const gw = 13 * k;
    const holes: [number, number][][] = [];
    for (let a = g0 + 2; a + 1.4 < g1 - 2; a += 2.8) for (let y = -gw + 2; y + 1.4 < gw - 2; y += 2.8) holes.push([[a, y], [a, y + 1.4], [a + 1.4, y + 1.4], [a + 1.4, y]]);
    b.plaque(fp, [[g0, -gw], [g0, gw], [g1, gw], [g1, -gw]], { code: 'D2', name: 'Grille', holes, paint: 'chassis' });
  }
  const al = fp.aAtZ(44 * k);
  if (al !== null) for (const y of [Wi / 2 - 9.5 * k, -(Wi / 2 - 9.5 * k)]) b.lamp(fp, al, y, 6.4 * k, { code: 'L1', rings: 2 });
  const ai = fp.aAtZ(32 * k);
  if (ai !== null) for (const y of [Wi / 2 - 9.5 * k, -(Wi / 2 - 9.5 * k)]) b.lamp(fp, ai, y, 2.8 * k, { code: 'L4', name: 'Side lamp' });
  // ----- the spare wheel on the bonnet, pegged through it -----
  const bn = b.panel('K2');
  const as = bn.aAtS(30 * k);
  if (as !== null) {
    const F = bn.surface(as, 0), sq = gripHole(t), rs = r * 0.92;
    bn.part.sub(rect(as - sq / 2, Wi / 2 - sq / 2, as + sq / 2, Wi / 2 + sq / 2));
    const art = wheelArt('steel', rs, sq, 0);
    const lay = (kind: 'back' | 'tyre' | 'rim', lvl: number, code: string, name: string) => {
      const sh = art[kind];
      const p = kit.part({ code, name, step: 12, frame: { o: [F.o[0] + F.n[0] * lvl * t, F.o[1], F.o[2] + F.n[2] * lvl * t], u: F.u, v: F.v, n: F.n }, outline: sh.cut[0], tags: { paint: kind === 'rim' ? 'trim' : 'tyre', fit: kind === 'tyre' ? undefined : 'peg' } });
      for (const h of sh.holes) p.sub(h);
      for (const l of sh.lines) p.engrave(l);
    };
    lay('back', 0, 'D5', 'Spare tyre back');
    lay('tyre', 1, 'D6', 'Spare tyre ring');
    lay('rim', 1, 'D7', 'Spare wheel rim');
    b.peg([F.o[0] - F.n[0] * t, F.o[1], F.o[2] - F.n[2] * t], F.n, F.u, 3 * t - 0.2, 12, 'X7', 'Spare wheel peg');
  }
  // ----- back: tail lamps either side of the door -----
  const rd = b.panel('K5');
  const t0 = rd.aAtZ(36 * k) ?? rd.a1 - 14, t1 = rd.aAtZ(29 * k) ?? rd.a1 - 6;
  for (const y of [Wi / 2 - 3.6 * k, -(Wi / 2 - 3.6 * k)]) b.plaque(rd, [[t0, y - 2.6 * k], [t0, y + 2.6 * k], [t1, y + 2.6 * k], [t1, y - 2.6 * k]], { code: 'D4', name: 'Tail lamp', paint: 'red' });
  const n0 = rd.aAtZ(42 * k) ?? rd.a1 - 20, n1 = rd.aAtZ(36.6 * k) ?? rd.a1 - 15;
  b.plaque(rd, [[n0, -8 * k], [n0, 8 * k], [n1, 8 * k], [n1, -8 * k]], { code: 'D8', name: 'Number plate', paint: 'lamp' });
  b.bumper('front', { z: 24 * k, depth: 6 * k, over: 0, code: 'U1', round: 1 });
  b.bumper('rear', { z: 24 * k, depth: 4 * k, over: 0, code: 'U2', round: 1 });
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 63 * k, code: 'D9', name: 'Door mirror', prof: [[0, belt - 4 * k], [0, belt - 1 * k], [5 * k, belt + 2 * k], [5 * k, belt + 8 * k], [8.6 * k, belt + 8 * k], [8.6 * k, belt + 2.6 * k], [6.4 * k, belt + 0.4 * k], [3 * k, belt - 4 * k]] });
  }
  // ----- roof rack: two rails, four bars lapped across them -----
  const roof = b.panel('K4');
  const rs0 = 76 * k, rs1 = 186 * k, rh = 7 * k, ry = Wi / 2 - 5 * k;
  const zr = roof.at(roof.a0)[1];
  const rails = ([1, -1] as const).map((side) => {
    const y0 = side * ry, len = rs1 - rs0;
    const p = kit.part({ code: 'D10', name: 'Roof rack rail', step: 12, frame: frame([size / 2 - rs0, y0 - t / 2, zr], [-1, 0, 0], [0, 0, 1]), outline: [[0, 0], [len, 0], [len, rh], [0, rh]], tags: { paint: 'chassis' } });
    for (let i = 0; i < 5; i++) { const x0 = 3 * k + (i * (len - 6 * k)) / 5; p.sub(rect(x0 + 1.6 * k, 1.6 * k, x0 + (len - 6 * k) / 5 - 1.6 * k, rh - 1.8 * k)); }
    kit.tabs(p, [0, 0], [len, 0], [0.06, 0.5, 0.94], 4, roof.part);
    return p;
  });
  for (let i = 0; i < 4; i++) {
    const s = rs0 + 9 * k + (i * (rs1 - rs0 - 18 * k)) / 3, bw = 2 * ry + 6 * k;
    const bar = kit.part({ code: 'D11', name: 'Roof rack bar', step: 12, frame: frame([size / 2 - s - t / 2, -bw / 2, zr], [0, 1, 0], [0, 0, 1]), outline: [[0, 1.8 * k], [bw, 1.8 * k], [bw, rh], [0, rh]], tags: { paint: 'chassis' } });
    for (const rail of rails) kit.crossLap(bar, rail, zr + rh / 2 + 0.6 * k);
  }
  return kit;
}

export const trail: CarModel = {
  id: 'trail',
  name: 'Trail 4x4',
  style: 'Classic short-wheelbase off-roader',
  sizeLabel: 'Length',
  defaultSize: 200,
  minSize: () => 160,
  maxSize: (sheet, m) => maxLength('trail', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.47 * L, 0.53 * L],
  build,
  paint: { groups: paintGroups({ body: '#7b8b66', roof: '#efeee6', glass: '#7b8b66', trim: '#c9cdd1', tyre: '#232220', inside: '#4f4a42', lamp: '#f6f1de', chassis: '#2f2e2c' }), of: paintOf },
};

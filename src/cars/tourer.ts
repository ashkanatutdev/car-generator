// Vintage Tourer: the open touring car of the nineteen-tens, from its real proportions (3.40 m
// long, 2.54 m wheelbase, 30 inch wheels) at 200 mm. Tall see-through spoked wheels standing clear
// of the body under swept mudguards, running boards between them, the brass radiator with its cap,
// a louvred bonnet, big brass headlamps on brackets and side lamps on the scuttle, an upright
// windscreen, the folding top up over front and rear benches, the rounded rear tub.
import { Kit } from '../geom/kit';
import { circle, rect, solid } from '../geom/poly';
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
  const r = 21.6 * k, W = 54 * k;
  const sF = 30 * k, sR = 177 * k;
  const belt = 72 * k;
  const spacers = 2, RUN = 0.3;
  const yWheel = W / 2 + t + RUN + spacers * t;
  const gW = yWheel + 3 * t + 1.4 - (W / 2 + t); // mudguard width, from the body side to past the wheel

  // mudguard lines: an arc over the wheel, running on into the running board
  const arc = (s: number, a0: number, a1: number, rad: number, n = 36): Pt[] =>
    Array.from({ length: n + 1 }, (_, i): Pt => { const a = a0 + ((a1 - a0) * i) / n; return [s + rad * Math.cos(a), r + rad * Math.sin(a)]; });
  const rg = r + t + 2.8;
  const frontGuard: Pt[] = [...arc(sF, Math.PI * 0.95, Math.PI * 0.2, rg), [sF + rg * Math.cos(Math.PI * 0.2) + 7 * k, r + rg * Math.sin(Math.PI * 0.2) - 6.5 * k], [62 * k, 29 * k]];
  const rearGuard: Pt[] = [[150 * k, 29 * k], [sR + rg * Math.cos(Math.PI * 0.82) - 7 * k, r + rg * Math.sin(Math.PI * 0.82) - 6 * k], ...arc(sR, Math.PI * 0.82, Math.PI * 0.05, rg)];
  // the splash aprons behind them, part of the body sides
  const apron = (g: Pt[]): Poly => [...g, [g[g.length - 1][0], 24 * k], [g[0][0], 24 * k]];

  const b = new Body(kit, {
    L: size, W,
    panels: [
      { code: 'K1', name: 'Radiator', path: [P(6, 26), P(6, 66)], paint: 'trim' },
      { code: 'K2', name: 'Bonnet', path: [P(6, 66), P(50, 66)], detail: (p) => { if (det) { p.line([[p.a0 + 1.5, 0], [p.a1 - 1.5, 0]]); p.line([[p.a0 + 1.5, p.Wi * 0.48], [p.a1 - 1.5, p.Wi * 0.48]]); p.line([[p.a0 + 1.5, -p.Wi * 0.48], [p.a1 - 1.5, -p.Wi * 0.48]]); } } },
      { code: 'K3', name: 'Scuttle', path: C([[50, 66], [55, 68.4], [62, 70]]) },
      { code: 'K4', name: 'Windscreen', path: [P(62, 70), P(63, 101)], paint: 'trim', glass: (p) => (win ? [roundRect(p.a0 + 3, 3, p.a1 - 3, p.Wi - 3, 1.5)] : []) },
      {
        code: 'K5', name: 'Folding top', paint: 'roof', path: C([[63, 101], [66, 107], [76, 111], [130, 112], [160, 108.4], [176, 99.6], [184.5, 86]]),
        detail: (p) => {
          if (!det) return;
          // the bows under the canvas
          for (const s of [78, 104, 130, 156]) { const a = p.aAtS(s * k); if (a !== null) p.line([[a, p.Wi * 0.48], [a, -p.Wi * 0.48]]); }
        },
      },
      { code: 'K6', name: 'Rear curtain', paint: 'roof', path: [P(184.5, 86), P(186.4, 72)], glass: (p) => (win ? [roundRect(p.a0 + 3, p.Wi * 0.32, p.a1 - 3.5, p.Wi * 0.68, 2.5)] : []) },
      { code: 'K7', name: 'Rear tub', path: C([[186.4, 72], [189.2, 63], [190.6, 50], [190.6, 33]]) },
      { code: 'K8', name: 'Tail', path: [P(190.6, 33), P(189, 24)] },
    ],
    bottom: [P(189, 24), P(8, 24), P(6, 26)],
    axles: [
      { s: sF, r, style: 'spoke', open: true, spacers, cap: 0.3 },
      { s: sR, r, style: 'spoke', open: true, spacers, cap: 0.3 },
    ],
    windows: win ? [[P(64, belt / k + 2), P(64, 112), P(182, 112), P(182, belt / k + 2)]] : [],
    belt: [P(-5, belt / k), P(205, belt / k)],
    outer: [apron(frontGuard), apron(rearGuard)],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();
  if (opt.interior !== false) {
    const sd = 64.5 * k;
    b.dashboard({ s: sd, top: Math.min(b.innerTop(sd - 2.5, sd + 2.5) - 0.8, zf + 34 * k), yd: Wi / 4, wheelR: 9.6 * k, column: 18 * k, detail: det });
    const zc = zf + t + 12 * k;
    b.seat({ sf: 92 * k, sb: 110 * k, y: 0, w: Wi - 1, zc, zt: zc + 30 * k, rake: 0.16, code: 'S1', bench: true });
    b.seat({ sf: 138 * k, sb: 158 * k, y: 0, w: Wi - 1, zc, zt: zc + 30 * k, rake: 0.16, code: 'S4', bench: true });
  }
  b.shell();
  b.outerSides();
  b.upperSides({ paint: 'roof' });
  if (det) {
    // the doors, the bonnet louvres, the body's beading
    b.sideLine([P(84, belt / k - 0.6), P(84, 33), P(112, 33), P(112, belt / k - 0.6)]);
    b.sideLine([P(130, belt / k - 0.6), P(130, 33), P(160, 33), P(160, belt / k - 0.6)]);
    for (let i = 0; i < 9; i++) b.sideLine([P(16 + i * 3.4, 52), P(16 + i * 3.4, 60)]);
    b.sideLine([P(6.5, 64), P(49.5, 64)]);
    b.sideLine([P(62, belt / k - 2.4), P(186, belt / k - 2.4)]);
  }
  // mudguards over the wheels, tabbed into the body sides
  b.mudguard(frontGuard, { width: gW, code: 'G1', name: 'Front mudguard', step: 9 });
  b.mudguard(rearGuard, { width: gW, code: 'G3', name: 'Rear mudguard', step: 9 });
  // running boards between them
  for (const side of [1, -1] as const) {
    const y0 = side * (W / 2 + t), z = 26.4 * k, s0 = 63 * k, s1 = 149 * k, wd = gW;
    const fr = side > 0 ? frame([size / 2, y0 + wd, z], [-1, 0, 0], [0, -1, 0]) : frame([size / 2, y0, z], [-1, 0, 0], [0, -1, 0]);
    const rb = kit.part({ code: 'D5', name: 'Running board', step: 12, frame: fr, outline: roundRect(s0, 0, s1, wd, 1), tags: { paint: 'chassis' } });
    if (det) for (const f of [0.25, 0.5, 0.75]) rb.engrave([[s0 + 2, wd * f], [s1 - 2, wd * f]]);
    const edge = side > 0 ? wd : 0;
    kit.tabs(rb, side > 0 ? [s1, edge] : [s0, edge], side > 0 ? [s0, edge] : [s1, edge], [0.2, 0.5, 0.8], 6, side > 0 ? b.outerL! : b.outerR!);
  }
  // the radiator: a brass core with its honeycomb, the filler cap through the bonnet
  const rp = b.panel('K1');
  const c0 = rp.aAtZ(30 * k), c1 = rp.aAtZ(61 * k);
  if (c0 !== null && c1 !== null) {
    const cw = Wi / 2 - 3;
    const holes: [number, number][][] = [];
    for (let a = c0 + 2; a + 1.3 < c1 - 2; a += 2.4) for (let y = -cw + 2; y + 1.3 < cw - 2; y += 2.4) holes.push([[a, y], [a, y + 1.3], [a + 1.3, y + 1.3], [a + 1.3, y]]);
    b.plaque(rp, [[c0, -cw], [c0, cw], [c1, cw], [c1, -cw]], { code: 'D2', name: 'Radiator core', holes, paint: 'chassis' });
  }
  const bn = b.panel('K2');
  const ac = bn.aAtS(9 * k);
  if (ac !== null) {
    const F = bn.surface(ac, 0), sq = gripHole(t);
    bn.part.sub(rect(ac - sq / 2, Wi / 2 - sq / 2, ac + sq / 2, Wi / 2 + sq / 2));
    b.peg([F.o[0] - F.n[0] * t, F.o[1], F.o[2] - F.n[2] * t], F.n, F.u, t + 4.5 * k, 12, 'X7', 'Radiator cap');
  }
  // brass headlamps on brackets either side of the radiator, side lamps on the scuttle
  // the headlamp brackets stand clear above the front mudguard
  const zGuard = r + Math.sqrt(Math.max(0, rg * rg - (sF - 9 * k) ** 2));
  const zHead = Math.max(50 * k, zGuard + 1.2 + 6.4 * k + 3.5 * k);
  const lamps: [number, number, number, number, string, string][] = [[9 * k, zHead, 6.4 * k, 9 * k, 'D3', 'L1'], [56 * k, 64 * k, 3.6 * k, 5 * k, 'D4', 'L4']];
  for (const [sl, zl, rl, out, pc, lc] of lamps) {
    for (const side of [1, -1] as const) {
      const zb = zl - rl - 3.5 * k;
      const prof = [...solid2(circle(out, zl, rl + 0.6, 40), rect(0, zb, out, zl), rect(0, zb, 3, zl))];
      const pod = b.sidePost(side, { s: sl, prof, code: pc, name: pc === 'D3' ? 'Lamp bracket' : 'Side lamp bracket', paint: 'chassis', step: 9 });
      const sq = gripHole(t);
      pod.sub(rect(out - sq / 2, zl - sq / 2, out + sq / 2, zl + sq / 2));
      b.lampAt({ o: [size / 2 - sl + t / 2, side * (W / 2 + t + out), zl], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, rl, { code: lc, name: pc === 'D3' ? 'Headlamp' : 'Side lamp', rings: 2 });
    }
  }
  // tail lamp and number plate at the back
  const tl = b.panel('K8');
  const t0 = tl.aAtZ(32 * k) ?? tl.a0 + 1, t1 = tl.aAtZ(26.5 * k) ?? tl.a1 - 1;
  b.plaque(tl, [[t0, -9 * k], [t0, 9 * k], [t1, 9 * k], [t1, -9 * k]], { code: 'D6', name: 'Number plate', paint: 'lamp' });
  b.plaque(tl, [[t0, Wi / 2 - 7 * k], [t0, Wi / 2 - 2.5 * k], [t1, Wi / 2 - 2.5 * k], [t1, Wi / 2 - 7 * k]], { code: 'D7', name: 'Tail lamp', paint: 'red' });
  return kit;
}

// union of shapes as one outline (helper for the lamp brackets)
function solid2(...p: Poly[]): Pt[] { return solid(p)[0].outer; }

export const tourer: CarModel = {
  id: 'tourer',
  name: 'Vintage Tourer',
  style: 'Nineteen-tens open tourer',
  sizeLabel: 'Length',
  defaultSize: 200,
  minSize: () => 170,
  maxSize: (sheet, m) => maxLength('tourer', build, sheet, m),
  options: COMMON_OPTIONS,
  footprint: (L) => [L, 0.5 * L, 0.56 * L],
  build,
  paint: { groups: paintGroups({ body: '#1d1d1c', roof: '#2b2723', trim: '#c9a24a', tyre: '#e6dfcd', inside: '#6b3b2a', lamp: '#f6f1de', chassis: '#262524' }), of: paintOf },
};

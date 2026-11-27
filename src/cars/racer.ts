// Grand Prix Racer: the cigar-shaped single-seater of the early sixties, from its real
// proportions (3.50 m long, 2.29 m wheelbase, 15 inch wheels) at 200 mm. Open wheels on upper and
// lower wishbones and uprights, a nose cone with its radiator intake, a wrap-round screen, the
// open cockpit with seat and wheel, a roll hoop, the engine cover, exhausts at the tail and a
// race number roundel on each side.
import { Kit } from '../geom/kit';
import { circle, rect } from '../geom/poly';
import { textLines } from '../geom/font';
import { frame } from '../geom/vec';
import { Body, bearingR } from './body';
import { COMMON_OPTIONS, REF, maxLength, paintGroups, paintOf, smooth } from './common';
import type { BuildArgs, CarModel, Pt } from '../types';

function build({ t, kerf, size, opt, joints = true }: BuildArgs) {
  const kit = new Kit({ t, kerf, joints });
  const k = size / REF;
  const P = (s: number, z: number): Pt => [s * k, z * k];
  const C = (pts: [number, number][], n = 8) => smooth(pts.map(([s, z]) => P(s, z)), n);
  const det = opt.details !== false;
  const rf = 16 * k, rr = 17.6 * k, W = 38 * k;
  const sF = 27 * k, sR = 158 * k;
  const RUN = 0.3, hubR = Math.min(3.7, 3.7 * k);
  const spacers = 4, up = 2;

  const b = new Body(kit, {
    L: size, W,
    panels: [
      {
        code: 'K1', name: 'Nose cone', path: C([[7, 8], [2.4, 12.5], [0.6, 18], [1.6, 23], [6, 27.4], [16, 30.4]]),
        glass: (p) => {
          const a0 = p.aAtZ(13.5 * k), a1 = p.aAtZ(23 * k);
          return a0 !== null && a1 !== null ? [[...circle((a0 + a1) / 2, p.Wi / 2, Math.min((a1 - a0) / 2, p.Wi / 2 - 3.2), 36)]] : [];
        },
      },
      { code: 'K2', name: 'Nose top', path: [P(16, 30.4), P(62, 34.6)], detail: (p) => { if (det) { p.line([[p.a0 + 2, p.Wi * 0.3], [p.a1 - 2, p.Wi * 0.3]]); p.line([[p.a0 + 2, -p.Wi * 0.3], [p.a1 - 2, -p.Wi * 0.3]]); } } },
      { code: 'K3', name: 'Cowl', path: C([[62, 34.6], [70, 36.8], [78, 37.6]]) },
      { code: 'O1', name: 'Cockpit', path: [P(78, 37.6), P(112, 38)], open: true },
      {
        code: 'K4', name: 'Engine cover', path: C([[112, 38], [118, 42.6], [128, 43.6], [150, 41.4], [172, 36.4], [189, 30.4]]),
        detail: (p) => {
          if (!det) return;
          // the cover's fasteners and its cooling louvres
          const a0 = p.aAtS(134 * k) ?? p.a0 + 20;
          for (let i = 0; i < 6; i++) for (const sg of [-1, 1]) p.line([[a0 + i * 2.2 * k, sg * 2 * k], [a0 + i * 2.2 * k, sg * p.Wi * 0.36]]);
        },
      },
      { code: 'K5', name: 'Tail', path: [P(189, 30.4), P(195, 19)] },
      { code: 'K6', name: 'Rear undertray', path: [P(195, 19), P(192, 6.5)] },
    ],
    bottom: [P(192, 6.5), P(8, 6.5), P(7, 8)],
    axles: [
      { s: sF, r: rf, style: 'star', cap: 0.3, open: true, spacers, upright: up, hub: hubR },
      { s: sR, r: rr, style: 'star', cap: 0.3, open: true, spacers, upright: up, hub: hubR },
    ],
  });
  const zf = b.zf, Wi = b.Wi;
  b.running();
  if (opt.interior !== false) {
    // the dashboard and wheel, the seat
    b.dashboard({ s: 83.5 * k, top: zf + t + 13 * k, yd: 0, wheelR: 7 * k, column: 6 * k, detail: det });
    b.seat({ sf: 93.5 * k, sb: 103 * k, y: 0, w: Wi - 1, zc: zf + t + 3 * k, zt: Math.max(zf + t + 10 * k, 37 * k), rake: 0.3, code: 'S1' });
  }
  // the screen: a frame standing on the cowl, and the roll hoop behind the driver
  b.bulkhead({ s: 80 * k, top: [[-Wi / 2, 37 * k], [-Wi / 2 + 2, 45 * k], [-Wi / 4, 47.6 * k], [Wi / 4, 47.6 * k], [Wi / 2 - 2, 45 * k], [Wi / 2, 37 * k]], code: 'P3', name: 'Screen', face: 'back', paint: 'glass', holes: [[[-Wi / 2 + 4, 39.4 * k], [-Wi / 4 + 1, 45.4 * k], [Wi / 4 - 1, 45.4 * k], [Wi / 2 - 4, 39.4 * k]]] });
  b.bulkhead({ s: 110 * k, top: [[-Wi / 2, 38 * k], [-Wi / 4, 52 * k], [Wi / 4, 52 * k], [Wi / 2, 38 * k]], code: 'P4', name: 'Roll hoop', face: 'front', paint: 'trim', holes: [[[-Wi / 4 + 2.6, 40 * k], [-Wi / 4 + 2.6, 49.4 * k], [Wi / 4 - 2.6, 49.4 * k], [Wi / 4 - 2.6, 40 * k]]] });
  b.shell();
  b.outerSides();
  if (det) {
    // the race number roundel, the cockpit edge
    for (const [s, n] of [[96, '8']] as [number, string][]) {
      const c = circle(s * k, 21 * k, 8.5 * k, 48);
      b.sideLine([...c, c[0]]);
      for (const l of textLines(n, s * k, 16.6 * k, 9 * k)) b.sideLine(l);
    }
    b.sideLine([P(78, 35.4), P(112, 35.8)]);
  }
  // ----- suspension: an upright on each wheel, held by upper and lower wishbones -----
  for (const [i, a] of b.o.axles.entries()) {
    const za = a.r, yU = W / 2 + t + RUN + up * t; // upright inner face
    const hole = bearingR(t);
    const hu = Math.max(8.8 * k, 8.6), du = Math.max(5.4 * k, 4.6);
    for (const side of [1, -1] as const) {
      const fr = side > 0 ? frame([size / 2, yU, 0], [-1, 0, 0], [0, 0, 1]) : frame([-size / 2, -yU, 0], [1, 0, 0], [0, 0, 1]);
      const m = (s: number) => (side > 0 ? s : size - s);
      const upr = kit.part({ code: i ? 'D4' : 'D3', name: 'Upright', step: 10, frame: fr, outline: rect(m(a.s) - du, za - hu, m(a.s) + du, za + hu), tags: { paint: 'chassis' } });
      upr.sub(circle(m(a.s), za, hole, 40));
      // wishbones: triangles from the body side out to the upright, above and below the axle
      for (const [j, zw] of [za + 4.4, za - 4.4 - t].entries()) {
        const y0 = side * (W / 2 + t), yE = side * yU, base = 9 * k, tip = 2.6;
        // local x = s, local y = |y| from the body side outwards
        const fr2 = side > 0 ? frame([size / 2, y0, zw + t], [-1, 0, 0], [0, 1, 0]) : frame([size / 2, y0, zw], [-1, 0, 0], [0, -1, 0]);
        const span = Math.abs(yE - y0);
        const wb = kit.part({ code: j ? 'D6' : 'D5', name: j ? 'Lower wishbone' : 'Upper wishbone', step: 10, frame: fr2, outline: [[a.s - base, 0], [a.s + base, 0], [a.s + tip, span], [a.s - tip, span]], tags: { paint: 'chassis' } });
        kit.tabs(wb, [a.s - base, 0], [a.s + base, 0], [0.22, 0.78], 3.2, side > 0 ? b.outerL! : b.outerR!);
        kit.tabs(wb, [a.s + tip, span], [a.s - tip, span], [0.5], Math.min(3.2, 2 * tip - 0.8), upr);
      }
    }
  }
  // the screen mirrors, the exhausts
  for (const side of [1, -1] as const) {
    b.sidePost(side, { s: 82 * k, code: 'D7', name: 'Mirror', prof: [[0, 32 * k], [0, 35 * k], [3 * k, 37 * k], [3 * k, 41 * k], [6.4 * k, 41 * k], [6.4 * k, 37.6 * k], [4.4 * k, 35.6 * k], [2 * k, 32 * k]] });
  }
  const tl = b.panel('K5');
  for (const z of [26 * k, 22 * k]) {
    const ae = tl.aAtZ(z);
    if (ae === null) continue;
    for (const y of [Wi * 0.26, -Wi * 0.26]) {
      const F = tl.surface(ae, y), sq = t - 0.08;
      tl.part.sub(rect(ae - sq / 2, Wi / 2 - y - sq / 2, ae + sq / 2, Wi / 2 - y + sq / 2));
      b.peg([F.o[0] - F.n[0] * t, F.o[1], F.o[2] - F.n[2] * t], F.n, F.u, t + 9 * k, 12, 'X8', 'Exhaust pipe');
    }
  }
  return kit;
}

export const racer: CarModel = {
  id: 'racer',
  name: 'Grand Prix Racer',
  style: 'Sixties open-wheel racer',
  sizeLabel: 'Length',
  defaultSize: 220,
  minSize: () => 190,
  maxSize: (sheet, m) => maxLength('racer', build, sheet, m),
  options: COMMON_OPTIONS.filter((o) => o.key !== 'windows'),
  footprint: (L) => [L, 0.44 * L, 0.26 * L],
  build,
  paint: { groups: paintGroups({ body: '#1f5c3a', trim: '#d9dcdf', tyre: '#1f1e1d', inside: '#2b2826', lamp: '#f6f1de', glass: '#cfd6d8', chassis: '#2f2e2c' }), of: paintOf },
};

// Fit test: the kit's joints in miniature, built with the same code as the cars. A base with a
// slot and a post with its tab (every body joint); a bearing plate with the round hole the square
// axle turns in, a short axle and a wheel disc with the square grip hole (the wheels press on,
// the axle turns freely); a peg hole (lamps and pegs press in).
import { Kit } from './geom/kit';
import { frame, Z } from './geom/vec';
import { circle, rect } from './geom/poly';
import { textLines } from './geom/font';
import { nest, placePt } from './geom/nest';
import { bearingR, gripHole } from './cars/body';
import type { PartIR, SheetLayout } from './types';

// label over the fit test in the all-in-one file (files are in English, like the manual)
export const FIT_TEST_MARK = 'FIT TEST - OPTIONAL';

export function fitTest({ t, kerf }: { t: number; kerf: number }): { parts: PartIR[]; sheet: SheetLayout } {
  const kit = new Kit({ t, kerf });
  const W = Math.max(40, 8 * t), D = Math.max(24, 5 * t);
  const base = kit.part({ code: 'T1', name: 'Fit test base', frame: frame([0, 0, 0], [1, 0, 0], [0, 1, 0]), outline: rect(0, 0, W, D) });
  const ph = Math.max(16, 4 * t);
  const post = kit.part({ code: 'T2', name: 'Fit test post', frame: frame([W / 2 - 10, D / 2 + t / 2, t], [1, 0, 0], Z), outline: rect(0, 0, 20, ph) });
  kit.tabs(post, [0, 0], [20, 0], [0.5], Math.max(8, 2 * t), base);
  const label = `${t}MM K${kerf.toFixed(2)}`;
  const h = Math.min(3, (W - 6) / (label.length * 0.95));
  for (const l of textLines(label, W / 2, D * 0.2, h)) base.engrave(l);
  // the wheelset: bearing plate, axle stub, wheel disc (placed apart, they are only cut)
  const br = bearingR(t), sq = gripHole(t);
  const bp = kit.part({ code: 'T3', name: 'Fit test bearing', frame: frame([100, 0, 0], [1, 0, 0], [0, 1, 0]), outline: rect(0, 0, 16, 16) });
  bp.sub(circle(8, 7, br, 40));
  for (const l of textLines('AXLE', 8, 12.6, 1.8)) bp.engrave(l);
  kit.part({ code: 'T4', name: 'Fit test axle', frame: frame([140, 0, 0], [1, 0, 0], [0, 1, 0]), outline: rect(0, 0, 24, t) });
  const wh = kit.part({ code: 'T5', name: 'Fit test wheel', frame: frame([180, 0, 0], [1, 0, 0], [0, 1, 0]), outline: circle(10, 10, 10, 64) });
  wh.sub(rect(10 - sq / 2, 10 - sq / 2, 10 + sq / 2, 10 + sq / 2));
  for (const l of textLines('WHEEL', 10, 4.2, 1.6)) wh.engrave(l);
  const { parts } = kit.build();
  // pack on a roomy sheet, then crop the sheet to the parts
  const { sheets } = nest(parts.map((p) => ({ id: p.id, cut: p.cut, area: p.area, label: null })), { w: 200, h: 200, margin: 3, gap: 3 });
  const sheet = sheets[0];
  let sw = 0, sh = 0;
  for (const pl of sheet.placements) {
    const p = parts.find((q) => q.id === pl.id)!;
    for (const s of p.cut) for (const q of s.outer) { const [x, y] = placePt(q, pl); sw = Math.max(sw, x); sh = Math.max(sh, y); }
  }
  sheet.w = Math.ceil(sw + 3);
  sheet.h = Math.ceil(sh + 3);
  return { parts, sheet };
}

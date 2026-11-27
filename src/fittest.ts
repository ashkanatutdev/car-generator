// Fit test: a small base with one slot and a post with one tab, built with the same joint code as the kits.
import { Kit } from './geom/kit';
import { frame, Z } from './geom/vec';
import { rect } from './geom/poly';
import { textLines } from './geom/font';
import { nest, placePt } from './geom/nest';
import type { PartIR, SheetLayout } from './types';

// label over the fit test in the all-in-one file (files are in English, like the manual)
export const FIT_TEST_MARK = 'FIT TEST - OPTIONAL';

export function fitTest({ t, kerf }: { t: number; kerf: number }): { parts: PartIR[]; sheet: SheetLayout } {
  const kit = new Kit({ t, kerf });
  const W = Math.max(36, 8 * t), D = Math.max(22, 5 * t);
  const base = kit.part({ code: 'T1', name: 'Fit test base', frame: frame([0, 0, 0], [1, 0, 0], [0, 1, 0]), outline: rect(0, 0, W, D) });
  const ph = Math.max(16, 4 * t);
  const post = kit.part({ code: 'T2', name: 'Fit test post', frame: frame([W / 2 - 10, D / 2 + t / 2, t], [1, 0, 0], Z), outline: rect(0, 0, 20, ph) });
  kit.tabs(post, [0, 0], [20, 0], [0.5], Math.max(8, 2 * t), base);
  const label = `${t}MM K${kerf.toFixed(2)}`;
  const h = Math.min(3, (W - 6) / (label.length * 0.95));
  for (const l of textLines(label, W / 2, D * 0.2, h)) base.engrave(l);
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

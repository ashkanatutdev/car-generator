// Config -> geometry IR -> sheets. Pure: the UI, the 3D view and the export all read this result.
import { nest } from './geom/nest';
import { perimeter } from './geom/poly';
import { splitPart } from './geom/split';
import type { GenerateArgs, GenerateResult, CarModel, Options, PartIR, SheetSize } from './types';

// Parts share one nesting footprint only when their cut outlines are the same point for point. A
// code, area and width are not enough: mirrored parts (left and right panels) match on all three,
// and sharing the footprint of the mirror image placed them over other parts.
const shapeKey = (p: PartIR) =>
  p.code + '|' + p.cut.map((s) => [s.outer, ...s.holes].map((r) => r.map(([x, y]) => x.toFixed(3) + ',' + y.toFixed(3)).join(' ')).join('/')).join('#');

export function optionDefaults(m: CarModel): Options {
  return Object.fromEntries(m.options.map((o) => [o.key, o.default]));
}

export function clampSize(m: CarModel, t: number, size: number, sheet: SheetSize, margin = 5) {
  const lo = m.minSize(t), hi = Math.max(lo, m.maxSize(sheet, margin));
  return { lo, hi, size: Math.min(hi, Math.max(lo, size)), fits: m.maxSize(sheet, margin) >= lo };
}

export function generate(m: CarModel, { t, kerf, size, sheet, opt = {}, labels = true, margin = 5, gap = 2 }: GenerateArgs): GenerateResult {
  const o = { ...optionDefaults(m), ...opt };
  const kit = m.build({ t, kerf, size, opt: o });
  const built = kit.build();
  const warnings = built.warnings;
  // paint group of every part, for the painted preview (pieces of a split plate inherit it)
  for (const p of built.parts) p.paint = m.paint ? m.paint.of(p) || m.paint.groups[0].key : null;
  // plates larger than the sheet are cut into puzzle-jointed pieces
  const maxW = sheet.w - 2 * margin - gap - 3, maxH = sheet.h - 2 * margin - gap - (labels ? 5 : 0) - 3;
  const parts: PartIR[] = [];
  for (const p of built.parts) {
    const pieces = splitPart(p, maxW, maxH, kerf);
    if (pieces) parts.push(...pieces); else parts.push(p);
  }
  parts.forEach((p, i) => { p.id = i; });
  const items = parts.map((p) => ({ id: p.id, cut: p.cut, area: p.area, label: labels ? p.code : null, key: shapeKey(p) }));
  const { sheets, failed } = nest(items, { w: sheet.w, h: sheet.h, margin, gap });
  const cutLength = parts.reduce((s, p) => s + perimeter(p.cut), 0);
  return { parts, sheets, failed, warnings, stats: { parts: parts.length, sheets: sheets.length, cutLength } };
}

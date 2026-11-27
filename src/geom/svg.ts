// Sheet SVG for the laser: 1:1 in mm. #FE0002 stroke = cut, #2366FF stroke = line engrave.
import { placePt } from './nest';
import { textLines } from './font';
import type { PartIR, Poly, SheetLayout } from '../types';

export interface SheetLayerOpts { labels?: boolean; engrave?: boolean; labelH?: number; dx?: number; dy?: number }
export interface SheetLayers { engrave: string[]; holes: string[]; outlines: string[] }

export const CUT = '#FE0002';
export const ENGRAVE = '#2366FF';

const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
const rawPathD = (pts: Poly, closed: boolean) => 'M' + pts.map(([x, y]) => f(x) + ' ' + f(y)).join('L') + (closed ? 'Z' : '');

/*
 * Returns the paths of one sheet split into layers, in sheet coordinates:
 * { engrave: [d], holes: [d], outlines: [d] }. Inner cuts come before outer cuts. dx and dy move every
 * path right and down by that many mm (used to put several sheets in one file).
 */
export function sheetLayers(sheet: SheetLayout, partsById: Map<number, PartIR>, { labels = true, engrave = true, labelH = 2.4, dx = 0, dy = 0 }: SheetLayerOpts = {}): SheetLayers {
  const L: SheetLayers = { engrave: [], holes: [], outlines: [] };
  const pathD = (pts: Poly, closed: boolean) => rawPathD(dx || dy ? pts.map(([x, y]): [number, number] => [x + dx, y + dy]) : pts, closed);
  for (const pl of sheet.placements) {
    const p = partsById.get(pl.id)!;
    const T = (pts: Poly) => pts.map((q) => placePt(q, pl));
    if (engrave) for (const line of p.engrave) L.engrave.push(pathD(T(line), false));
    if (labels && pl.label) for (const line of textLines(p.code, pl.label[0], pl.label[1], labelH)) {
      // font is Y up; sheet is Y down
      L.engrave.push(pathD(line.map(([x, y]): [number, number] => [x, 2 * pl.label![1] - y]), false));
    }
    for (const sl of p.slits || []) L.holes.push(pathD(T(sl), false));
    for (const s of p.cut) {
      for (const h of s.holes) L.holes.push(pathD(T(h), true));
      L.outlines.push(pathD(T(s.outer), true));
    }
  }
  return L;
}

export function sheetSVG(sheet: SheetLayout, partsById: Map<number, PartIR>, opts: SheetLayerOpts = {}) {
  const L = sheetLayers(sheet, partsById, opts);
  const w = f(sheet.w), h = f(sheet.h);
  const line = (d: string, c: string) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="0.1"/>`;
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">`,
    ...L.engrave.map((d) => line(d, ENGRAVE)),
    ...L.holes.map((d) => line(d, CUT)),
    ...L.outlines.map((d) => line(d, CUT)),
    `</svg>`,
  ].join('\n');
}

export const SHEET_GAP = 20; // mm between sheets in the combined file
export const MARK = '#9A9A9A';   // frame and label of an optional sheet: no cut or engrave colour, so Studio leaves it unassigned
const OPTIONAL_GAP = 40, FRAME = 4, MARK_TEXT_H = 4;

export interface SheetEntry { sheet: SheetLayout; partsById: Map<number, PartIR>; opts?: SheetLayerOpts; optional?: string }
export interface CombinedLayout {
  w: number; h: number;
  sheets: { x: number; y: number; w: number; h: number; layers: SheetLayers }[];
  /** grey paths: frame and label around the optional sheets */
  marks: string[];
}

/*
 * All sheets side by side, left to right, along the top edge. An optional sheet (the fit test) sits
 * further away, inside a grey frame with its label above it.
 */
export function combinedLayout(entries: SheetEntry[]): CombinedLayout {
  const out: CombinedLayout = { w: 0, h: 0, sheets: [], marks: [] };
  let x = 0;
  entries.forEach(({ sheet, partsById, opts, optional }, i) => {
    if (i) x += optional ? OPTIONAL_GAP : SHEET_GAP;
    let dx = x, dy = 0, right = x + sheet.w, bottom = sheet.h;
    if (optional) {
      const top = MARK_TEXT_H + 3, fw = sheet.w + 2 * FRAME, fh = sheet.h + 2 * FRAME;
      out.marks.push(rawPathD([[x, top], [x + fw, top], [x + fw, top + fh], [x, top + fh]], true));
      const cy = MARK_TEXT_H / 2 + 0.5;
      // font is Y up; the file is Y down
      for (const line of textLines(optional, x + fw / 2, cy, MARK_TEXT_H)) out.marks.push(rawPathD(line.map(([px, py]): [number, number] => [px, 2 * cy - py]), false));
      dx = x + FRAME; dy = top + FRAME; right = x + fw; bottom = top + fh;
    }
    out.sheets.push({ x: dx, y: dy, w: sheet.w, h: sheet.h, layers: sheetLayers(sheet, partsById, { ...opts, dx, dy }) });
    x = right;
    out.h = Math.max(out.h, bottom);
  });
  out.w = x;
  return out;
}

/* All sheets in one SVG, for Open in Studio (which takes a single file) and the download. */
export function sheetsSVG(entries: SheetEntry[]) {
  const line = (d: string, c: string) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="0.1"/>`;
  const C = combinedLayout(entries);
  const W = f(C.w), H = f(C.h);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">`,
    ...C.sheets.flatMap(({ layers: L }) => [...L.engrave.map((d) => line(d, ENGRAVE)), ...L.holes.map((d) => line(d, CUT)), ...L.outlines.map((d) => line(d, CUT))]),
    ...C.marks.map((d) => line(d, MARK)),
    `</svg>`,
  ].join('\n');
}

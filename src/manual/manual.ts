/*
 * Assembly manual (PDF, A4) from the same result as the sheets: cover, sheet layouts, parts list,
 * one page per assembly step (parts box, picture with the new parts lifted above their place,
 * short numbered lines naming the slots, glue or press-fit badge), the finished model.
 * Runs in the browser: the pictures come from a viewer of its own.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { placePt } from '../geom/nest';
import { area } from '../geom/poly';
import { Viewer, type PaintColors } from '../view3d/viewer';
import type { Finish } from '../materials';
import type { GenerateResult, CarModel, PartIR, Poly, Pt, Shape, SheetSize } from '../types';

export interface ManualOpts {
  /** file name stem of the sheets */
  base: string;
  fitName: string;
  /** material label, e.g. "Basswood plywood" */
  material: string;
  t: number;
  sheet: SheetSize;
  size: number;
  sizeLabel: string;
  labels: boolean;
  finish?: Finish;
  paint?: PaintColors;
}
/** JPEG data URLs of the cover, the finished model and every step */
export interface Shots { cover: string; done: string; steps: Map<number, string> }
interface StepGroup { code: string; name: string; rep: PartIR; qty: number; joins: Set<string>; under: Set<string>; glued: boolean }

const PW = 595.28, PH = 841.89, M = 56;
const hex = (c: string) => rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255);
const C = {
  bg: hex('#f9f8f5'), ink: hex('#292825'), grey: hex('#6f6a64'), line: hex('#ddd6cc'), card: hex('#ffffff'),
  wood: hex('#ead6b0'), edge: hex('#7a5634'), engr: hex('#b39167'), dark: hex('#292825'),
};

const f2 = (v: number) => (Math.round(v * 100) / 100).toString();
const ring = (pts: Poly, wantCCW: boolean) => ((area(pts) > 0) === wantCCW ? pts : pts.slice().reverse());
// shapes -> one SVG path (y down), outer rings one way and holes the other so the nonzero fill keeps the holes open
function shapesPath(shapes: Shape[], T: (p: Pt) => Pt) {
  let d = '';
  for (const s of shapes) for (const [pts, outer] of [[s.outer, true], ...s.holes.map((h): [Poly, boolean] => [h, false])] as [Poly, boolean][]) {
    d += 'M' + ring(pts, outer).map((q) => T(q).map(f2).join(' ')).join('L') + 'Z';
  }
  return d;
}
const linesPath = (lines: Poly[], T: (p: Pt) => Pt) => lines.map((l) => 'M' + l.map((q) => T(q).map(f2).join(' ')).join('L')).join('');

function wrap(text: string, font: PDFFont, size: number, maxW: number) {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(' ')) {
    const next = cur ? cur + ' ' + w : w;
    if (cur && font.widthOfTextAtSize(next, size) > maxW) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

// pictures of every step (and the finished model) from a hidden viewer
function takeShots(parts: PartIR[], { finish, paint, steps }: { finish?: Finish; paint?: PaintColors; steps: number[] }): Shots {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;height:900px;';
  document.body.appendChild(host);
  const v = new Viewer(host, {});
  try {
    v.reduced = true;
    v.setFinish(finish!);
    v.setModel(parts, { refit: true });
    const lift = Math.max(6, 0.12 * v.R!);
    const shots = { steps: new Map<number, string>() } as Shots;
    for (const s of steps) shots.steps.set(s, v.shot({ step: s, explode: lift }));
    shots.done = v.shot({ w: 1000, h: 1200 });
    if (paint) v.setPaint(paint);
    shots.cover = v.shot({ w: 1000, h: 1200 });
    return shots;
  } finally {
    v.dispose();
    host.remove();
  }
}

/*
 * car, result (generate()), opts: { base (file name stem), fitName, material (label), t, sheet
 * {w, h}, size, labels, finish, paint }
 */
export async function buildManual(car: CarModel, result: GenerateResult, opts: ManualOpts) {
  const steps = [...new Set(result.parts.map((p) => p.step))].sort((a, b) => a - b);
  return manualPdf(car, result, opts, takeShots(result.parts, { finish: opts.finish, paint: opts.paint, steps }));
}

// the document itself; shots: { cover, done, steps: Map(step -> JPEG data URL) }
export async function manualPdf(car: CarModel, result: GenerateResult, opts: ManualOpts, shots: Shots) {
  const { parts, sheets } = result;
  const steps = [...new Set(parts.map((p) => p.step))].sort((a, b) => a - b);

  const pdf = await PDFDocument.create();
  pdf.setTitle(`${car.name} assembly`);
  pdf.setAuthor('Car Kits');
  pdf.setCreator('Car Kits');
  pdf.setProducer('Car Kits');
  const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  const img = async (url: string) => pdf.embedJpg(url);

  let n = 0;
  const page = () => {
    const p = pdf.addPage([PW, PH]);
    p.drawRectangle({ x: 0, y: 0, width: PW, height: PH, color: C.bg });
    n += 1;
    const s = String(n);
    p.drawText(s, { x: PW / 2 - R.widthOfTextAtSize(s, 8) / 2, y: 28, size: 8, font: R, color: C.grey });
    return p;
  };
  const text = (p: PDFPage, s: string, x: number, y: number, size: number, font = R, color = C.ink) => p.drawText(s, { x, y, size, font, color });
  const picture = async (p: PDFPage, url: string, x: number, yTop: number, w: number) => {
    const im = await img(url), h = (w * im.height) / im.width;
    p.drawImage(im, { x, y: yTop - h, width: w, height: h });
    return h;
  };
  const sheetOf = new Map<number, number>();
  sheets.forEach((s, i) => s.placements.forEach((pl) => sheetOf.set(pl.id, i + 1)));
  // joints name the parts by their code before a plate is cut in pieces (P0 -> P0a, P0b)
  const nameOf = new Map<string, string>(), stepOf = new Map<string, number>();
  for (const q of parts) for (const c of [q.code, q.code.replace(/[a-z]$/, '')]) {
    if (!nameOf.has(c)) nameOf.set(c, q.name);
    stepOf.set(c, Math.min(stepOf.get(c) ?? Infinity, q.step));
  }

  // cover
  {
    const p = page();
    text(p, car.name, M, PH - 118, 40, B);
    const sub = `${opts.sizeLabel} ${Math.round(opts.size)} mm  ·  ${opts.t} mm ${opts.material}  ·  ${parts.length} parts  ·  ${sheets.length} sheets ${opts.sheet.w} x ${opts.sheet.h} mm`;
    text(p, sub, M, PH - 146, 11, R, C.grey);
    await picture(p, shots.cover, M + 20, PH - 180, PW - 2 * M - 40);
  }

  // sheets, two per page
  for (let i = 0; i < sheets.length; i += 2) {
    const p = page();
    for (let k = 0; k < 2 && i + k < sheets.length; k++) {
      const s = sheets[i + k], top = PH - 70 - k * 370, bw = 440, bh = 320;
      const sc = Math.min((bw - 16) / s.w, (bh - 16) / s.h), w = s.w * sc, h = s.h * sc;
      const x0 = (PW - w) / 2, y0 = top - 28;
      text(p, `Sheet ${i + k + 1}`, x0, top, 14, B);
      const fn = `${opts.base}-sheet-${i + k + 1}.svg`;
      text(p, fn, x0 + w - R.widthOfTextAtSize(fn, 8.5), top, 8.5, R, C.grey);
      p.drawRectangle({ x: x0, y: y0 - h, width: w, height: h, color: C.card, borderColor: C.line, borderWidth: 0.8 });
      const byId = new Map(parts.map((q) => [q.id, q]));
      for (const pl of s.placements) {
        const q = byId.get(pl.id)!, T = (pt: Pt) => placePt(pt, pl);
        p.drawSvgPath(shapesPath(q.shapes, T), { x: x0, y: y0, scale: sc, color: C.wood, borderColor: C.edge, borderWidth: 0.35 });
      }
      for (const pl of s.placements) {
        const q = byId.get(pl.id)!;
        let cx: number, cy: number;
        if (pl.label) [cx, cy] = pl.label;
        else {
          const pts = q.shapes[0].outer.map((pt) => placePt(pt, pl));
          cx = pts.reduce((a, b) => a + b[0], 0) / pts.length; cy = pts.reduce((a, b) => a + b[1], 0) / pts.length;
        }
        const fs = 5.2, tw = B.widthOfTextAtSize(q.code, fs);
        text(p, q.code, x0 + cx * sc - tw / 2, y0 - cy * sc - fs / 3, fs, B);
      }
    }
  }

  // before you cut, parts list
  {
    let p = page(), y = PH - 90;
    text(p, 'Before you cut', M, y, 22, B);
    y -= 30;
    const bullets = [
      `Cut ${opts.fitName} on a scrap first. The tab and the wheel must press on by hand and the axle turn freely in the bearing: loose, raise the kerf; tight, lower it.`,
      'Bend the curved panels slowly along their flex cuts before you fit them; plywood bends best.',
      `Layers: red = cut, blue = engrave${opts.labels ? ' (the part codes are engraved on the waste next to each part)' : ''}. Engrave first, cut last.`,
      'Keep the parts of each sheet together and check the code before you take a part out.',
      'You need: wood glue, fine sandpaper. No glue on the axles and wheels: they must turn.',
    ];
    for (const b of bullets) {
      const ls = wrap(b, R, 10.5, PW - 2 * M - 16);
      p.drawCircle({ x: M + 3, y: y + 3.5, size: 2.2, color: C.ink });
      ls.forEach((l, i) => text(p, l, M + 14, y - i * 15, 10.5));
      y -= ls.length * 15 + 6;
    }
    y -= 20;
    text(p, 'Parts', M, y, 22, B);
    y -= 28;
    const head = () => {
      for (const [s, x] of [['Code', M], ['Part', M + 60], ['Qty', M + 330], ['Sheet', M + 380]] as [string, number][]) text(p, s, x, y, 8.5, B, C.grey);
      y -= 6;
      p.drawLine({ start: { x: M, y }, end: { x: PW - M, y }, thickness: 0.6, color: C.line });
      y -= 13;
    };
    head();
    const rows = new Map<string, { name: string; qty: number; sheets: Set<number | undefined> }>();
    for (const q of parts) {
      const r = rows.get(q.code) || { name: q.name, qty: 0, sheets: new Set() };
      r.qty += 1; r.sheets.add(sheetOf.get(q.id));
      rows.set(q.code, r);
    }
    for (const [code, r] of rows) {
      if (y < 60) { p = page(); y = PH - 80; head(); }
      text(p, code, M, y, 9.5, B);
      text(p, r.name, M + 60, y, 9.5);
      text(p, String(r.qty), M + 330, y, 9.5);
      text(p, ([...r.sheets].filter(Boolean) as number[]).sort((a, b) => a - b).join(', '), M + 380, y, 9.5);
      y -= 14;
    }
  }

  // one page per step
  for (let si = 0; si < steps.length; si++) {
    const s = steps[si], here = parts.filter((q) => q.step === s);
    const groups = new Map<string, StepGroup>();
    for (const q of here) {
      const g = groups.get(q.code) || { code: q.code, name: q.name, rep: q, qty: 0, joins: new Set(), under: new Set(), glued: true };
      g.qty += 1;
      // only parts already in place (or in this step) are named
      q.joins.forEach((c) => { if ((stepOf.get(c) ?? Infinity) <= s) g.joins.add(c); });
      q.heldBy.forEach((c) => { if ((stepOf.get(c) ?? Infinity) <= s) g.under.add(c); });
      g.glued = g.glued && q.glued;
      groups.set(q.code, g);
    }
    const p = page();
    text(p, String(si + 1), M, PH - 100, 40, B);

    // parts box: every new part at one scale, its code and count under it
    const bx = M + 70, bw = PW - M - bx, gl = [...groups.values()], perRow = Math.min(6, gl.length), rowsN = Math.ceil(gl.length / perRow);
    const cellW = (bw - 24) / perRow, cellH = rowsN > 1 ? 70 : 96, bh = rowsN * (cellH + 22) + 16, btop = PH - 60;
    p.drawRectangle({ x: bx, y: btop - bh, width: bw, height: bh, color: C.card, borderColor: C.line, borderWidth: 0.8 });
    const sc = Math.min(...gl.map((g) => Math.min((cellW - 14) / g.rep.box.w, cellH / g.rep.box.h)), 2.2);
    gl.forEach((g, i) => {
      const r = Math.floor(i / perRow), c = i % perRow, b = g.rep.box;
      const cx = bx + 12 + cellW * (c + 0.5), top = btop - 12 - r * (cellH + 22);
      const x = cx - (b.w * sc) / 2, y = top - (cellH - b.h * sc) / 2;
      const T = ([px, py]: Pt): Pt => [px - b.x0, b.y1 - py];
      p.drawSvgPath(shapesPath(g.rep.shapes, T), { x, y, scale: sc, color: C.wood, borderColor: C.edge, borderWidth: 0.4 });
      if (g.rep.engrave.length) p.drawSvgPath(linesPath(g.rep.engrave, T), { x, y, scale: sc, borderColor: C.engr, borderWidth: 0.3 });
      const lab = `${g.code}`, q = `  x${g.qty}`, lw = B.widthOfTextAtSize(lab, 9) + R.widthOfTextAtSize(q, 9);
      text(p, lab, cx - lw / 2, top - cellH - 14, 9, B);
      text(p, q, cx - lw / 2 + B.widthOfTextAtSize(lab, 9), top - cellH - 14, 9, R);
    });

    const ph = await picture(p, shots.steps.get(s)!, M - 10, btop - bh - 14, PW - 2 * M + 20);

    // badge and the numbered lines
    let y = btop - bh - 14 - ph - 18;
    const glue = gl.some((g) => (g.glued || g.rep.tags.how === 'glue') && !g.rep.fit && si > 0);
    p.drawRectangle({ x: M, y: y - 34, width: 120, height: 34, color: C.card, borderColor: C.dark, borderWidth: 1, opacity: 1 });
    text(p, glue ? 'GLUE' : 'PRESS FIT', M + 60 - B.widthOfTextAtSize(glue ? 'GLUE' : 'PRESS FIT', 12) / 2, y - 22, 12, B);
    const lines = gl.map((g) => stepLine(g, nameOf, si === 0));
    let ty = y - 4, num = 0;
    for (const l of lines) {
      if (ty < 50) break;
      num += 1;
      p.drawCircle({ x: M + 146, y: ty - 3.5, size: 6.5, color: C.dark });
      text(p, String(num), M + 146 - B.widthOfTextAtSize(String(num), 7.5) / 2, ty - 6.2, 7.5, B, C.card);
      for (const w of wrap(l, R, 10, PW - M - (M + 160))) { text(p, w, M + 160, ty - 7, 10); ty -= 14; }
      ty -= 6;
    }
  }

  // the finished model
  {
    const p = page();
    text(p, 'Finished', M, PH - 100, 28, B);
    await picture(p, shots.done, M + 20, PH - 130, PW - 2 * M - 40);
  }
  return pdf.save();
}

// one short line per part group: what goes where
function stepLine(g: StepGroup, nameOf: Map<string, string>, first: boolean) {
  const own0 = `${g.name} ${g.code}`;
  if (g.rep.fit === 'axle') return `Slide each ${own0} through the arch into the round holes of its two bearers${g.qty > 1 ? ` (x${g.qty})` : ''}. It must turn freely; do not glue.`;
  if (g.rep.fit === 'wheel') {
    if (/spacer/i.test(g.name)) return `Slide a ${own0} onto each end of the axles (x${g.qty}), square hole on the square axle.`;
    if (/back/i.test(g.name)) return `Press a ${own0} onto each end of the axles (x${g.qty}), square hole on the square axle, until it sits just clear of the body.`;
    if (/rim/i.test(g.name)) return `Press a ${own0} on against each tyre back (x${g.qty}), inside its tyre ring, engraved side out.`;
    return `Press a ${own0} onto each axle end (x${g.qty}). Spin the wheels: the axle turns with them.`;
  }
  if (g.rep.fit === 'peg') return `Push the ${own0} into its square hole${g.qty > 1 ? ` (x${g.qty})` : ''}.`;
  if (g.rep.tags.how === 'glue') {
    const onto = g.rep.tags.onto as string | undefined;
    return onto ? `Glue the ${own0} onto the ${nameOf.get(onto) || ''} ${onto}, over its engraved outline.` : `Glue the ${own0} on, over its engraved outline.`;
  }
  if (g.rep.tags.how === 'frame' && /bridge/i.test(g.name)) return `Push the side tabs of the ${own0} into the slots of two Axle bearers, then turn the Floor over and push all three into its slots (x${g.qty}).`;
  if (g.rep.tags.how === 'frame') return `Each pair of ${own0} goes onto a bridge (x${g.qty}).`;
  const pair = g.joins.has(g.code);
  const qty = g.qty > 1 && !pair ? ` (x${g.qty})` : '';
  const own = `${g.name} ${g.code}${qty}`;
  if (g.glued && /tyre ring/i.test(g.name)) return `Glue a ${g.name} ${g.code} onto each tyre back${g.qty > 1 ? ` (x${g.qty})` : ''}, on its engraved circle.`;
  if (g.glued) return first ? `Lay the ${own} flat, engraved side up.` : `Glue the ${own} onto its engraved outline.`;
  const names = (codes: string[]) => {
    const list = codes.slice(0, 3).map((c) => `${nameOf.get(c) || ''} ${c}`.trim());
    const tail = codes.length > 3 ? ' and the parts around it' : '';
    return (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]) + tail;
  };
  const others = [...g.joins].filter((c) => c !== g.code), under = [...g.under].filter((c) => c !== g.code);
  const onto = under.length ? ` Press it down onto the tabs of ${names(under)}.` : '';
  if (!others.length) {
    if (pair) return `Slide the two ${own} plates into each other at their slots.${onto}`;
    return under.length ? `Set the ${own} in place.${onto}` : `Lay the ${own} flat, engraved side up.`;
  }
  return `${pair ? `Slide the two ${own} plates into each other, then push` : `Push the tabs of the ${own}`} into the slots of ${names(others)}.${onto}`;
}

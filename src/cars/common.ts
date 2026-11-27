// Shared by the car files: scaling, size limits from the real parts, small drawing helpers.
import type { Kit } from '../geom/kit';
import type { BuildArgs, CarOption, PaintGroup, PartIR, Poly, Pt, SheetSize } from '../types';

/** every car is drawn at this length and scaled to the size asked */
export const REF = 200;

export const COMMON_OPTIONS: CarOption[] = [
  { key: 'windows', label: 'Open windows', type: 'switch', default: true },
  { key: 'interior', label: 'Seats and dashboard', type: 'switch', default: true },
  { key: 'details', label: 'Engraved details', type: 'switch', default: true },
];

/** paint groups every car has; each car gives its own colours */
export function paintGroups(c: { body: string; roof?: string; trim: string; tyre: string; inside: string; chassis?: string; accent?: string; glass?: string; lamp?: string; red?: string }): PaintGroup[] {
  const g: PaintGroup[] = [{ key: 'body', label: 'Body', color: c.body }];
  g.push({ key: 'roof', label: 'Roof', color: c.roof || c.body });
  g.push({ key: 'glass', label: 'Window frames', color: c.glass || c.body });
  if (c.accent) g.push({ key: 'accent', label: 'Stripes', color: c.accent });
  g.push(
    { key: 'trim', label: 'Chrome', color: c.trim }, { key: 'tyre', label: 'Tyres', color: c.tyre }, { key: 'inside', label: 'Interior', color: c.inside },
    { key: 'lamp', label: 'Lamps', color: c.lamp || '#f4efdc' }, { key: 'red', label: 'Tail lamps', color: c.red || '#b3202a' }, { key: 'chassis', label: 'Chassis', color: c.chassis || '#3d3b39' },
  );
  return g;
}
export const paintOf = (p: PartIR) => (p.tags.paint as string) || 'body';

/*
 * The largest length at which every part still fits the sheet (turned either way). Parts scale with
 * the length, tabs do not: measured at two lengths and solved for the linear growth.
 */
const cache = new Map<string, { a: number[]; b: number[]; c: number[]; d: number[] }>();
export function maxLength(id: string, build: (a: BuildArgs) => Kit, sheet: SheetSize, margin: number) {
  if (!cache.has(id)) {
    const dims = (L: number) => build({ t: 3, kerf: 0, size: L, opt: { windows: true, interior: true, details: false } }).build().parts.map((p) => [p.box.w, p.box.h]);
    // parts scale with the length (tabs do not): two builds give the growth of every part
    const A = dims(160), B = dims(240);
    cache.set(id, { a: A.map((x) => x[0]), b: A.map((x) => x[1]), c: B.map((x) => x[0]), d: B.map((x) => x[1]) });
  }
  const m = cache.get(id)!;
  const sw = sheet.w - 2 * margin - 6, sh = sheet.h - 2 * margin - 10;
  let best = Infinity;
  for (let i = 0; i < m.a.length; i++) {
    // size(L) = p + q L for both sides of the box
    const qw = (m.c[i] - m.a[i]) / 80, pw = m.a[i] - 160 * qw, qh = (m.d[i] - m.b[i]) / 80, ph = m.b[i] - 160 * qh;
    const fit = (W: number, H: number) => Math.min(qw > 1e-6 ? (W - pw) / qw : Infinity, qh > 1e-6 ? (H - ph) / qh : Infinity);
    best = Math.min(best, Math.max(fit(sw, sh), fit(sh, sw)));
  }
  return Math.floor(best);
}

/** points of a smooth curve through the given points (Catmull-Rom), for silhouettes */
export function smooth(pts: Pt[], steps = 6): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)) as Pt);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** a rectangle with rounded corners */
export function roundRect(x0: number, y0: number, x1: number, y1: number, r: number, n = 5): Poly {
  r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  const out: Poly = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * (i / n); out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  };
  corner(x1 - r, y0 + r, -Math.PI / 2);
  corner(x1 - r, y1 - r, 0);
  corner(x0 + r, y1 - r, Math.PI / 2);
  corner(x0 + r, y0 + r, Math.PI);
  return out;
}

/** rounds every corner of a polygon by up to r (a fillet cut on the inside of each corner) */
export function fillet(pts: Pt[], r: number, n = 4): Pt[] {
  const out: Pt[] = [];
  const N = pts.length;
  for (let i = 0; i < N; i++) {
    const p = pts[i], a = pts[(i + N - 1) % N], b = pts[(i + 1) % N];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const d = Math.min(r, la / 2.2, lb / 2.2);
    const pa: Pt = [p[0] + ((a[0] - p[0]) * d) / la, p[1] + ((a[1] - p[1]) * d) / la];
    const pb: Pt = [p[0] + ((b[0] - p[0]) * d) / lb, p[1] + ((b[1] - p[1]) * d) / lb];
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t;
      out.push([u * u * pa[0] + 2 * u * t * p[0] + t * t * pb[0], u * u * pa[1] + 2 * u * t * p[1] + t * t * pb[1]]);
    }
  }
  return out;
}

/** a closed polyline (for engraving rings) */
export const closed = (p: Poly): Poly => [...p, p[0]];

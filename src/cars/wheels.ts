/*
 * Wheel faces. Every wheel is two 3 mm discs pressed onto the square axle: the back (plain, or the
 * same as the face for see-through spokes) and the face with the rim. Both have the square grip
 * hole. Openings always leave at least 1.2 mm of wood: round the grip hole, between openings and
 * inside the tyre.
 */
import { circle, rect } from '../geom/poly';
import type { Poly, Pt } from '../types';

export type WheelStyle = 'spoke' | 'hubcap' | 'whitewall' | 'alloy' | 'steel' | 'star' | 'chrome';

export interface WheelLayer { cut: Poly[]; holes: Poly[]; lines: Poly[] }

const ring = (r: number) => { const c = circle(0, 0, r, Math.max(24, Math.round(r * 6))); return [...c, c[0]]; };

/** an opening between two spokes of constant width sw, from radius r0 to r1, between angles a0 and a1 */
export function pocket(r0: number, r1: number, a0: number, a1: number, sw: number): Poly | null {
  const half = (rho: number) => Math.asin(Math.min(0.99, sw / 2 / rho));
  const o0 = a0 + half(r1), o1 = a1 - half(r1), i0 = a0 + half(r0), i1 = a1 - half(r0);
  if (o1 - o0 < 0.05 || (i1 - i0) * r0 < 1.2) return null;
  const pts: Pt[] = [];
  const n = Math.max(4, Math.round(((o1 - o0) * r1) / 0.8));
  for (let i = 0; i <= n; i++) { const a = o0 + ((o1 - o0) * i) / n; pts.push([r1 * Math.cos(a), r1 * Math.sin(a)]); }
  const m = Math.max(2, Math.round(((i1 - i0) * r0) / 0.8));
  for (let i = m; i >= 0; i--) { const a = i0 + ((i1 - i0) * i) / m; pts.push([r0 * Math.cos(a), r0 * Math.sin(a)]); }
  return pts;
}

/*
 * The layers of a wheel: the back disc (the tyre seen from behind), then on top of it the tyre ring
 * (glued) with the rim inside it (pressed on the axle), then the hubcap (pressed on the axle's end).
 */
export function wheelArt(style: WheelStyle, r: number, sq: number, capR = 0): { back: WheelLayer; tyre: WheelLayer; rim: WheelLayer; cap: WheelLayer; spacer: WheelLayer } {
  const f = faceArt(style, r, sq, capR);
  const rim = r - Math.max(2.2, r * 0.26);
  const inR = circle(0, 0, rim + 0.1, Math.max(48, Math.round(r * 8)));
  const tyre: WheelLayer = { cut: [f.back.cut[0]], holes: [inR], lines: [ring(r - 0.9)] };
  const rimL: WheelLayer = { cut: [circle(0, 0, rim - 0.1, Math.max(48, Math.round(r * 8)))], holes: f.face.holes, lines: f.face.lines.slice(1) };
  return { back: { ...f.back, lines: [...f.back.lines, ring(rim + 0.1)] }, tyre, rim: rimL, cap: f.cap, spacer: f.spacer };
}

function faceArt(style: WheelStyle, r: number, sq: number, capR = 0): { back: WheelLayer; face: WheelLayer; cap: WheelLayer; spacer: WheelLayer } {
  const grip = rect(-sq / 2, -sq / 2, sq / 2, sq / 2);
  const disc = circle(0, 0, r, Math.max(48, Math.round(r * 8)));
  const tyre = Math.max(2.2, r * 0.26);
  const rim = r - tyre; // inside of the tyre
  const hub = sq * 0.71 + 2.4; // wood kept round the grip hole
  const plain = (): WheelLayer => ({ cut: [disc], holes: [grip], lines: [] });
  const face: WheelLayer = { cut: [disc], holes: [grip], lines: [ring(rim)] };
  // hubcap: a disc over the middle of the rim, pressed on the axle's end
  const rc = Math.max(hub + 1.2, r * capR);
  const cap: WheelLayer = { cut: [circle(0, 0, rc, 48)], holes: [grip], lines: [ring(rc - 0.9), ring(rc * 0.45)] };
  const spacer: WheelLayer = { cut: [circle(0, 0, Math.min(r * 0.45, sq + 4.5), 32)], holes: [grip], lines: [] };
  const extra = { cap, spacer };
  const room = rim - 1.2 - hub; // radial room for openings
  const spokes = (n: number, sw: number, r0: number, r1: number, rot = 0) => {
    const out: Poly[] = [];
    // the openings start where the gap between two spokes is wide enough to cut
    r0 = Math.max(r0, (n * (sw + 1.6)) / (2 * Math.PI));
    for (let i = 0; i < n; i++) {
      const a0 = rot + (i / n) * Math.PI * 2, a1 = rot + ((i + 1) / n) * Math.PI * 2;
      const p = pocket(r0, r1, a0, a1, sw);
      if (p) out.push(p);
    }
    return out;
  };
  switch (style) {
    case 'spoke': {
      // artillery spokes, open right through both discs
      if (room > 2.5) {
        const n = r > 16 ? 12 : 10, sw = Math.max(1.3, r * 0.075);
        const holes = spokes(n, sw, hub + 0.6, rim - 1.2);
        face.holes.push(...holes);
        face.lines.push(ring(hub));
        return { back: { cut: [disc], holes: [grip, ...holes], lines: [] }, face, ...extra };
      }
      break;
    }
    case 'alloy': {
      if (room > 2.5) face.holes.push(...spokes(5, Math.max(2.2, r * 0.2), hub + 0.8, rim - 1.2, Math.PI / 2));
      face.lines.push(ring(hub + 0.2));
      break;
    }
    case 'star': {
      if (room > 2.5) face.holes.push(...spokes(6, Math.max(1.6, r * 0.12), hub + 0.6, rim - 1.2, Math.PI / 6));
      break;
    }
    case 'steel': {
      // a pressed steel wheel: a ring of round holes, the rim rolled at the edge
      const n = r > 14 ? 8 : 6, rc = (hub + rim) / 2, hr = Math.min((rim - hub) / 2 - 1.2, (Math.PI * rc) / n - 1.0);
      if (hr >= 0.9) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; face.holes.push(circle(rc * Math.cos(a), rc * Math.sin(a), hr, 24)); }
      face.lines.push(ring(rim - 0.9), ring(hub - 0.4));
      break;
    }
    case 'whitewall':
      face.lines.push(ring(r - tyre * 0.45));
      face.lines.push(ring(rim * 0.72), ring(rim * 0.3));
      break;
    case 'chrome':
      face.lines.push(ring(rim - 0.8), ring(rim * 0.62), ring(rim * 0.3));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        face.lines.push([[rim * 0.66 * Math.cos(a), rim * 0.66 * Math.sin(a)], [(rim - 1.2) * Math.cos(a), (rim - 1.2) * Math.sin(a)]]);
      }
      break;
    case 'hubcap':
    default:
      face.lines.push(ring(rim * 0.68), ring(rim * 0.28));
      break;
  }
  return { back: plain(), face, ...extra };
}

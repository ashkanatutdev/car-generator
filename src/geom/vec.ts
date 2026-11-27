// 3D vector helpers. World space: mm, Z up, origin at the centre of the model footprint.
import type { Frame, Plane, Vec3 } from '../types';

export const V = (x = 0, y = 0, z = 0): Vec3 => [x, y, z];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: Vec3) => mul(a, 1 / len(a));
export const lerp = (a: Vec3, b: Vec3, s: number) => add(a, mul(sub(b, a), s));

export const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];

/*
 * A frame places a flat part in the world.
 * Local 2D (x, y) in mm with Y up; the part is extruded from local z = 0 to z = t along n.
 * n always points to the visible side, which is the side facing the laser (engraved side).
 */
export function frame(o: Vec3, u: Vec3, v: Vec3): Frame {
  u = norm(u);
  v = norm(v);
  return { o, u, v, n: norm(cross(u, v)) };
}

// Frame from an origin, the in-plane x direction and the outward normal.
export function frameUN(o: Vec3, u: Vec3, n: Vec3): Frame {
  u = norm(u);
  n = norm(n);
  return { o, u, v: cross(n, u), n };
}

export const toWorld = (f: Frame, x: number, y: number, z = 0) => add(add(add(f.o, mul(f.u, x)), mul(f.v, y)), mul(f.n, z));
export function toLocal(f: Frame, p: Vec3): Vec3 {
  const d = sub(p, f.o);
  return [dot(d, f.u), dot(d, f.v), dot(d, f.n)];
}

// Plane: { n, d } with points p satisfying dot(n, p) = d
export const plane = (n: Vec3, p: Vec3): Plane => ({ n: norm(n), d: dot(norm(n), p) });
export const offsetPlane = (pl: Plane, s: number): Plane => ({ n: pl.n, d: pl.d + s });

// Intersection of three planes (null if degenerate)
export function meet3(a: Plane, b: Plane, c: Plane): Vec3 | null {
  const bc = cross(b.n, c.n), ca = cross(c.n, a.n), ab = cross(a.n, b.n);
  const det = dot(a.n, bc);
  if (Math.abs(det) < 1e-12) return null;
  return mul(add(add(mul(bc, a.d), mul(ca, b.d)), mul(ab, c.d)), 1 / det);
}

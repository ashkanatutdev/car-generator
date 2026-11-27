// Shared shapes of the geometry IR. All lengths are mm.
import type { Kit } from './geom/kit';

/** 2D point in a part's local plane (Y up) or on a sheet (Y down) */
export type Pt = [number, number];
/** closed ring or open polyline */
export type Poly = Pt[];
/** 3D world point or direction (Z up) */
export type Vec3 = [number, number, number];

/** an outline with its holes */
export interface Shape { outer: Poly; holes: Poly[] }

/** places a flat part in the world: local x along u, y along v, extruded 0..t along n */
export interface Frame { o: Vec3; u: Vec3; v: Vec3; n: Vec3 }
/** points p with dot(n, p) = d */
export interface Plane { n: Vec3; d: number }

export interface Box { x0: number; y0: number; x1: number; y1: number; w: number; h: number }

/**
 * A part bent along its local x (a flex-cut panel): local (x, y, z) maps to
 * mid(x) + v * y + nrm(x) * (z - t / 2), mid and nrm interpolated along x by arc length acc.
 */
export interface Bend { mid: Vec3[]; nrm: Vec3[]; acc: number[]; v: Vec3 }

/** one built part (the IR the sheets, the 3D view, the manual and the export all read) */
export interface PartIR {
  id: number;
  code: string;
  name: string;
  step: number;
  tags: Record<string, unknown>;
  /** codes this part tabs into or laps with */
  joins: string[];
  /** codes that tab into this part */
  heldBy: string[];
  /** no joint at all: glued on its engraved outline */
  glued: boolean;
  frame: Frame;
  t: number;
  /** nominal outline, local 2D */
  shapes: Shape[];
  /** shapes grown by kerf / 2 */
  cut: Shape[];
  engrave: Poly[];
  /** open cut lines inside the part (the flex cuts of a bent panel) */
  slits?: Poly[];
  /** set on a bent panel; the frame is then only its rough placement */
  bend?: Bend;
  box: Box;
  area: number;
  /** paint group, set by generate() */
  paint?: string | null;
  /** [index, count] when a plate was split to fit the sheet */
  piece?: [number, number];
  /** wheels, hubs and axles turn about this axle in the 3D preview: a point on it and its direction (world) */
  spin?: { o: Vec3; axis: Vec3; r: number };
  /** how the part goes on when it has no tab: pressed onto an axle or a peg */
  fit?: 'axle' | 'wheel' | 'peg';
}

export interface Placement { id: number; k: number; tx: number; ty: number; label: Pt | null }
export interface SheetLayout { w: number; h: number; placements: Placement[] }
export interface SheetSize { w: number; h: number }

export type OptionValue = boolean | string;
export type Options = Record<string, OptionValue>;

export type CarOption =
  | { key: string; label: string; type: 'switch'; default: boolean }
  | { key: string; label: string; type: 'choice'; default: string; choices: [string, string][] };

export interface PaintGroup { key: string; label: string; color: string }

export interface BuildArgs { t: number; kerf: number; size: number; opt: Options; joints?: boolean }

export interface CarModel {
  id: string;
  name: string;
  /** the real car it is drawn after, in a few words (shown under the name) */
  style: string;
  sizeLabel: string;
  defaultSize: number;
  minSize: (t: number) => number;
  maxSize: (sheet: SheetSize, margin: number) => number;
  options: CarOption[];
  /** finished size [x, y, z] for a size */
  footprint: (size: number) => Vec3;
  build: (args: BuildArgs) => Kit;
  paint?: { groups: PaintGroup[]; of: (p: PartIR) => string | null | undefined };
}

export interface GenerateArgs {
  t: number;
  kerf: number;
  size: number;
  sheet: SheetSize;
  opt?: Options;
  labels?: boolean;
  margin?: number;
  gap?: number;
}

export interface GenerateResult {
  parts: PartIR[];
  sheets: SheetLayout[];
  failed: number[];
  warnings: string[];
  stats: { parts: number; sheets: number; cutLength: number };
}

/*
 * 3D preview. Reads the same part IR as the sheets and the export.
 *
 * Coordinates: the IR world is mm with Z up (see geom/vec.js). three.js is Y up, so the content
 * group is turned once (rotation.x = -PI/2); meshes and geometry are never flipped on their own.
 * Each part is its local outline extruded by t along +z, placed by its frame matrix.
 *
 * Lifetimes: per build -> geometries of the content group. Per finish (and thickness) -> the
 * materials and the textures they own. Per paint scheme -> one material set per paint group. Per viewer -> renderer, controls, environment, shadow.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { faceCanvas, plyCanvas } from './textures';
import { MATERIALS, type Finish } from '../materials';
import { bendPoint } from '../geom/map';
import { intersectShapes, solid, rect } from '../geom/poly';
import type { PartIR, Vec3 } from '../types';

/** the materials of a part: faces, cut edges, both highlighted for the current step, engraved lines */
interface MatSet {
  face: THREE.Material; side: THREE.Material; faceHi: THREE.Material; sideHi: THREE.Material;
  line: THREE.LineBasicMaterial;
}
type SheetMats = MatSet & { face: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; own: THREE.Texture[] };
/** paint colour per paint group, or null for the bare sheet */
export type PaintColors = Record<string, string> | null;
export interface ShotOpts { step?: number; explode?: number; w?: number; h?: number; bg?: number; quality?: number }

const TILE_MM = 60;

// Materials for one finish. Wood and MDF: textured face, darker laser-burnt edge (plywood shows
// its plies). Acrylic: glossy or transmissive physical material, polished edges.
function makeMaterials(f: Finish, t: number): SheetMats {
  const own: THREE.Texture[] = []; // textures created here, disposed with the materials
  const tex = (canvas: HTMLCanvasElement, rx: number, ry: number, srgb = true) => {
    const x = new THREE.CanvasTexture(canvas);
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.repeat.set(rx, ry);
    if (srgb) x.colorSpace = THREE.SRGBColorSpace;
    x.anisotropy = 4;
    own.push(x);
    return x;
  };
  const hi = { emissive: new THREE.Color(0x3a2a12), emissiveIntensity: 0.35 };
  let face: (extra?: THREE.MeshPhysicalMaterialParameters) => THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  let side: (extra?: THREE.MeshPhysicalMaterialParameters) => THREE.Material;
  if (f.kind === 'acrylic') {
    // see-through sheets: glossy and partly transparent (no refraction pass: the canvas has no
    // background to refract); the cut edges catch more light, so they are a little more opaque
    const see = f.transmission || 0;
    const base = {
      // mirrors: not fully metallic, or they only reflect the dim studio and turn dark
      color: new THREE.Color(f.face).multiplyScalar(f.metal || see ? 1 : 0.9), roughness: f.metal ? 0.3 : f.roughness ?? 0.1,
      metalness: f.metal ? 0.7 : 0, clearcoat: f.metal ? 0 : 1, clearcoatRoughness: 0.05, envMapIntensity: f.metal ? 2.2 : 1.4,
      transparent: see > 0, opacity: 1 - see * 0.72,
    };
    face = (extra = {}) => new THREE.MeshPhysicalMaterial({ ...base, ...extra });
    side = (extra = {}) => new THREE.MeshPhysicalMaterial({
      ...base, metalness: 0, roughness: 0.15, opacity: Math.min(1, base.opacity + 0.3),
      ...(f.metal ? { color: new THREE.Color(0x8e9092) } : {}), ...extra,
    });
  } else {
    const map = tex(faceCanvas(f)!, 1 / TILE_MM, 1 / TILE_MM);
    const edgeMap = f.plies ? tex(plyCanvas(f), 1 / 40, 1 / t) : null;
    face = (extra = {}) => new THREE.MeshStandardMaterial({ map, bumpMap: f.kind === 'wood' ? map : null, bumpScale: 0.35, roughness: f.kind === 'wood' ? 0.78 : 0.85, ...extra });
    side = (extra = {}) => new THREE.MeshStandardMaterial(edgeMap ? { map: edgeMap, roughness: 0.92, ...extra } : { color: new THREE.Color(f.edge), roughness: 0.92, ...extra });
  }
  return {
    own,
    face: face(), side: side(), faceHi: face(hi), sideHi: side(hi),
    line: new THREE.LineBasicMaterial({ color: new THREE.Color(f.line), transparent: true, opacity: f.kind === 'acrylic' ? 0.9 : 0.7 }),
  };
}

// Painted look: one colour per part group, satin paint over the sheet's grain (bump only)
function makePaint(hex: string, bump: THREE.Texture | null): MatSet {
  const c = new THREE.Color(hex);
  const hi = { emissive: new THREE.Color(0x40362a), emissiveIntensity: 0.35 };
  const face = (extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, bumpMap: bump, bumpScale: 0.12, ...extra });
  const side = (extra = {}) => new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.78), roughness: 0.7, ...extra });
  return {
    face: face(), side: side(), faceHi: face(hi), sideHi: side(hi),
    line: new THREE.LineBasicMaterial({ color: c.clone().multiplyScalar(0.45), transparent: true, opacity: 0.75 }),
  };
}

// dispose a sheet's materials, then the textures they own
function disposeSet(s: SheetMats) {
  for (const [k, v] of Object.entries(s)) if (k !== 'own') (v as THREE.Material).dispose();
  s.own.forEach((x) => x.dispose());
}

// a flat part: its outline extruded through the sheet, placed by the mesh matrix
function flatGeometry(p: PartIR) {
  const sh = p.shapes[0];
  const shape = new THREE.Shape(sh.outer.map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes = sh.holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ExtrudeGeometry(shape, { depth: p.t, bevelEnabled: false, curveSegments: 1 });
}

// a bent panel: the flat outline cut in narrow strips across its length, each strip extruded and
// every vertex carried onto the curve (world coordinates, identity matrix)
function bentGeometry(p: PartIR) {
  const b = p.bend!, box = p.box, step = 1.2;
  const out: [number[], number[]][] = [[[], []], [[], []]];
  for (let a = box.x0; a < box.x1 - 1e-6; a += step) {
    const band = intersectShapes(p.shapes, solid([rect(a, box.y0 - 1, Math.min(box.x1, a + step), box.y1 + 1)]));
    for (const sh of band) {
      const shape = new THREE.Shape(sh.outer.map(([x, y]) => new THREE.Vector2(x, y)));
      shape.holes = sh.holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
      const g = new THREE.ExtrudeGeometry(shape, { depth: p.t, bevelEnabled: false, curveSegments: 1 });
      const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
      for (const grp of g.groups) {
        const [P, U] = out[grp.materialIndex ?? 0];
        for (let i = grp.start; i < grp.start + grp.count; i++) {
          P.push(...bendPoint(b, p.t, pos.getX(i), pos.getY(i), pos.getZ(i)));
          U.push(uv.getX(i), uv.getY(i));
        }
      }
      g.dispose();
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...out[0][0], ...out[1][0]], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...out[0][1], ...out[1][1]], 2));
  const n0 = out[0][0].length / 3, n1 = out[1][0].length / 3;
  geo.addGroup(0, n0, 0);
  geo.addGroup(n0, n1, 1);
  geo.computeVertexNormals();
  return geo;
}

function shadowTexture() {
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  grd.addColorStop(0, 'rgba(0,0,0,0.28)');
  grd.addColorStop(0.55, 'rgba(0,0,0,0.12)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, N, N);
  return new THREE.CanvasTexture(c);
}

export class Viewer {
  el: HTMLElement;
  onZoom?: (zoom: number) => void;
  reduced: boolean;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  pmrem: THREE.PMREMGenerator;
  envRT: THREE.WebGLRenderTarget;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  rig: THREE.Group;
  content: THREE.Group;
  shadowTex: THREE.CanvasTexture;
  shadow: THREE.MeshBasicMaterial;
  finish: Finish;
  t: number;
  mat: SheetMats;
  paint: PaintColors;
  paintMat: Record<string, MatSet>;
  meshes: THREE.Mesh[];
  step: number;
  /** wheels turning (preview only): the car rolls forward at this speed, mm/s */
  roll: boolean;
  rollAt: number;
  fitDist: number;
  size: [number, number];
  spring: { x: number; v: number; target: number; y: number; vy: number; ty: number };
  dragging: boolean;
  t0: number;
  ro: ResizeObserver;
  raf: number;
  // set later
  declare pendingFit?: boolean;
  declare fitted?: boolean;
  declare bounds?: THREE.Box3;
  declare R?: number;
  declare centre?: THREE.Vector3;
  declare explode?: number;
  declare last?: number;
  declare _down?: (e: PointerEvent) => void;
  declare _move?: (e: PointerEvent) => void;
  declare _up?: () => void;
  // the preview's step tags (not the manual's viewer): a hook after every frame, the hovered part
  declare onFrame?: () => void;
  declare hover?: number[] | null;
  declare hoverMat?: [THREE.Material, THREE.Material];

  constructor(el: HTMLElement, { onZoom }: { onZoom?: (zoom: number) => void } = {}) {
    this.el = el;
    this.onZoom = onZoom;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(r);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.4;
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.6, 1, 0.45);
    this.scene.add(sun);

    this.camera = new THREE.PerspectiveCamera(40, 1, 1, 50000);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.95;
    this.controls.addEventListener('change', () => this.reportZoom());

    this.rig = new THREE.Group(); // ambient motion only
    this.content = new THREE.Group(); // rebuilt on every model change
    this.content.rotation.x = -Math.PI / 2;
    this.rig.add(this.content);
    this.scene.add(this.rig);

    this.shadowTex = shadowTexture();
    this.shadow = new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false });
    this.finish = MATERIALS[0].finishes[0];
    this.t = 3;
    this.mat = makeMaterials(this.finish, this.t);
    this.paint = null; // { group: '#rrggbb' } or null for the bare sheet
    this.paintMat = {};

    this.meshes = [];
    this.step = 0;
    this.roll = false;
    this.rollAt = 0;
    this.fitDist = 1;
    this.size = [0, 0];
    this.spring = { x: 0, v: 0, target: 0, y: 0, vy: 0, ty: 0 };
    this.dragging = false;
    this.t0 = performance.now();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.bindDrag();
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  bindDrag() {
    const el = this.renderer.domElement;
    let last: [number, number, number] | null = null;
    this._down = (e: PointerEvent) => { this.dragging = true; last = [e.clientX, e.clientY, performance.now()]; };
    this._move = (e: PointerEvent) => {
      if (!this.dragging || !last) return;
      const dt = Math.max(8, performance.now() - last[2]);
      const vx = (e.clientX - last[0]) / dt, vy = (e.clientY - last[1]) / dt;
      this.spring.target = Math.max(-0.06, Math.min(0.06, vx * 0.05));
      this.spring.ty = Math.max(-0.04, Math.min(0.04, vy * 0.03));
      last = [e.clientX, e.clientY, performance.now()];
    };
    this._up = () => { this.dragging = false; this.spring.target = 0; this.spring.ty = 0; };
    el.addEventListener('pointerdown', this._down);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
  }

  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return; // mounted hidden: keep the current view until a real size arrives
    this.size = [w, h];
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.pendingFit) this.fit();
  }

  clear() {
    for (const o of [...this.content.children]) {
      o.traverse((n) => (n as THREE.Mesh).geometry?.dispose());
      this.content.remove(o);
    }
    this.meshes = [];
  }

  setFinish(f: Finish) {
    if (f === this.finish) return;
    this.finish = f;
    this.rebuildMaterials();
  }

  setPaint(colors: PaintColors) {
    if (JSON.stringify(colors) === JSON.stringify(this.paint)) return;
    this.paint = colors;
    this.rebuildPaint();
    this.applyStep();
  }

  rebuildPaint() {
    for (const set of Object.values(this.paintMat)) for (const v of Object.values(set)) v.dispose();
    this.paintMat = {};
    if (this.paint) for (const [k, hex] of Object.entries(this.paint)) this.paintMat[k] = makePaint(hex, this.mat.face.map);
  }

  // the material set of a part: its paint group when painted, else the sheet finish
  mats(group: string | null | undefined) {
    return (this.paint && this.paintMat[group as string]) || this.mat;
  }

  rebuildMaterials() {
    const old = this.mat;
    this.mat = makeMaterials(this.finish, this.t);
    this.rebuildPaint(); // the paint bumps with the new grain
    this.applyStep();
    disposeSet(old);
  }

  setModel(parts: PartIR[], { refit = false } = {}) {
    this.clear();
    const t = parts[0]?.t || this.t;
    if (t !== this.t) { this.t = t; this.rebuildMaterials(); }
    const box = new THREE.Box3();
    for (const p of parts) {
      const mesh = new THREE.Mesh(p.bend ? bentGeometry(p) : flatGeometry(p), [this.mat.face, this.mat.side]);
      mesh.matrixAutoUpdate = false;
      if (!p.bend) {
        const { o, u, v, n } = p.frame;
        mesh.matrix.makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...n)).setPosition(...o);
      }
      mesh.userData.base = mesh.matrix.clone();
      mesh.userData.step = p.step;
      mesh.userData.paint = p.paint;
      mesh.userData.id = p.id;
      mesh.userData.code = p.code;
      mesh.userData.name = p.name;
      mesh.userData.spin = p.spin;
      // parts that go in under the floor are lifted down for the manual's pictures
      mesh.userData.below = p.tags.how === 'frame';
      const lines = [...p.engrave, ...(p.slits || [])];
      if (lines.length) {
        const pts: number[] = [];
        const put = (x: number, y: number) => {
          if (p.bend) pts.push(...bendPoint(p.bend, p.t, x, y, p.t + 0.03));
          else pts.push(x, y, p.t + 0.03);
        };
        for (const line of lines) for (let i = 0; i + 1 < line.length; i++) {
          // bent panels: short pieces so the lines follow the curve
          const [x0, y0] = line[i], [x1, y1] = line[i + 1];
          const n = p.bend ? Math.max(1, Math.ceil(Math.abs(x1 - x0) / 1.5)) : 1;
          for (let k = 0; k < n; k++) {
            put(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
            put(x0 + ((x1 - x0) * (k + 1)) / n, y0 + ((y1 - y0) * (k + 1)) / n);
          }
        }
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        mesh.add(new THREE.LineSegments(lg, this.mat.line));
      }
      this.content.add(mesh);
      this.meshes.push(mesh);
    }
    this.content.updateMatrixWorld(true);
    for (const m of this.meshes) box.expandByObject(m);
    // soft contact shadow on the ground (world z = 0)
    const size = box.getSize(new THREE.Vector3());
    const s = Math.max(size.x, size.z) * 1.5;
    const sg = new THREE.PlaneGeometry(s, s);
    const shadow = new THREE.Mesh(sg, this.shadow);
    shadow.position.set((box.min.x + box.max.x) / 2, -(box.min.z + box.max.z) / 2, -0.2);
    this.content.add(shadow);
    this.bounds = box;
    this.applyStep();
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    this.R = Math.max(1, sphere.radius);
    this.centre = sphere.center;
    this.controls.minDistance = 1.2 * this.R;
    this.controls.maxDistance = 8 * this.R;
    if (refit || !this.fitted) this.fit();
  }

  setRoll(on: boolean) {
    this.roll = on && !this.reduced;
    if (!this.roll) this.applyStep();
  }

  // wheels, hubs and axles turn about their axle: as far as the car would roll at 60 mm/s
  spinWheels() {
    const q = new THREE.Matrix4(), back = new THREE.Matrix4(), fwd = new THREE.Matrix4();
    for (const m of this.meshes) {
      const sp = m.userData.spin as { o: Vec3; axis: Vec3; r: number } | undefined;
      if (!sp || !m.visible) continue;
      const ang = -this.rollAt / sp.r;
      fwd.makeTranslation(sp.o[0], sp.o[1], sp.o[2]);
      back.makeTranslation(-sp.o[0], -sp.o[1], -sp.o[2]);
      q.makeRotationAxis(new THREE.Vector3(...sp.axis), ang);
      m.matrix.copy(m.userData.base).premultiply(back).premultiply(q).premultiply(fwd);
    }
  }

  setStep(n: number) {
    this.step = n;
    this.applyStep();
  }

  applyStep() {
    const n = this.step;
    for (const m of this.meshes) {
      const s = m.userData.step;
      m.visible = !n || s <= n;
      const hi = n && s === n, M = this.mats(m.userData.paint);
      const hot = this.hoverMat && this.hover?.includes(m.userData.id);
      m.material = hot ? this.hoverMat! : hi ? [M.faceHi, M.sideHi] : [M.face, M.side];
      for (const c of m.children) (c as THREE.LineSegments).material = M.line;
      // manual pictures: the parts of this step hover above their place
      m.matrix.copy(m.userData.base);
      if (hi && this.explode) m.matrix.premultiply(new THREE.Matrix4().makeTranslation(0, 0, m.userData.below ? -this.explode : this.explode));
    }
  }

  /** the parts that light up in the hover colour (part ids, or null) */
  setHover(ids: number[] | null, color: string) {
    if (!this.hoverMat) {
      const c = new THREE.Color(color);
      this.hoverMat = [
        new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.75), emissive: c, emissiveIntensity: 0.2, roughness: 0.7 }),
      ];
    }
    if ((ids ?? []).join() === (this.hover ?? []).join()) return;
    this.hover = ids;
    this.applyStep();
  }

  fit() {
    if (!this.R) return;
    if (!this.size[0]) { this.pendingFit = true; return; }
    this.pendingFit = false;
    this.fitted = true;
    const dir = new THREE.Vector3(0.9, 0.42, 1.25).normalize();
    this.fitDist = 3.2 * this.R;
    this.controls.target.copy(this.centre!);
    this.camera.position.copy(this.centre!).addScaledVector(dir, this.fitDist);
    this.controls.update();
    this.reportZoom();
  }

  distance() { return this.camera.position.distanceTo(this.controls.target); }

  reportZoom() { this.onZoom?.(this.fitDist / this.distance()); }

  zoomTo(z: number) {
    const d = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, this.fitDist / z));
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.camera.position.copy(this.controls.target).addScaledVector(dir, d);
    this.controls.update();
  }

  zoomBy(f: number) { this.zoomTo((this.fitDist / this.distance()) * f); }

  loop(now: number) {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    if (!this.reduced) {
      const s = this.spring, k = 400, c = 22;
      s.v += (k * (s.target - s.x) - c * s.v) * dt;
      s.x += s.v * dt;
      s.vy += (k * (s.ty - s.y) - c * s.vy) * dt;
      s.y += s.vy * dt;
      const t = (now - this.t0) / 1000;
      this.rig.rotation.y = Math.sin(t * 0.31) * 0.012 + Math.sin(t * 0.173) * 0.006 + s.x;
      this.rig.rotation.x = Math.sin(t * 0.227) * 0.005 + s.y;
      this.rig.position.y = Math.sin(t * 0.41) * (this.R || 100) * 0.004;
    }
    if (this.roll) { this.rollAt += dt * 60; this.spinWheels(); }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this._down!);
    window.removeEventListener('pointermove', this._move!);
    window.removeEventListener('pointerup', this._up!);
    this.clear();
    disposeSet(this.mat);
    this.paint = null;
    this.rebuildPaint();
    this.hoverMat?.forEach((m) => m.dispose());
    this.shadow.dispose();
    this.shadowTex.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    el.remove();
  }

  /*
   * Still picture for the assembly manual: everything up to `step` (0 = the finished model), the
   * parts of that step lifted by `explode` mm, framed on what is visible, on a flat background.
   * Use on a viewer of its own: it stops the animation loop.
   */
  shot({ step = 0, explode = 0, w = 1200, h = 900, bg = 0xf9f8f5, quality = 0.86 }: ShotOpts = {}) {
    cancelAnimationFrame(this.raf);
    this.explode = step ? explode : 0;
    this.setStep(step);
    this.content.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const m of this.meshes) if (m.visible) box.expandByObject(m);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // frame the corners of the visible box: the camera backs off until every corner is in view
    const dir = new THREE.Vector3(0.9, 0.42, 1.25).normalize(), c = box.getCenter(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right);
    const tv = Math.tan((this.camera.fov * Math.PI) / 360), th = tv * this.camera.aspect;
    let d = 0;
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
      d = Math.max(d, p.dot(dir) + Math.abs(p.dot(right)) / th, p.dot(dir) + Math.abs(p.dot(up)) / tv);
    }
    this.camera.position.copy(c).addScaledVector(dir, d * 1.06);
    this.camera.lookAt(c);
    this.renderer.setClearColor(bg, 1);
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/jpeg', quality);
  }

  // Development helper: look at a world point (mm, Z up) from a direction
  lookAt(p: Vec3, dist: number, az = 35, el = 20) {
    const target = new THREE.Vector3(p[0], p[2], -p[1]);
    const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(dir, dist);
    this.controls.update();
  }
}

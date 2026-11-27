/*
 * Code tags of an assembly step in the 3D preview. Every code in the current step gets one tag
 * beside the model ("N1 ×16" for identical parts) with a line to each of its parts. The tags sit in a
 * column on each side of the step's parts, sorted by height so the lines do not cross, and follow
 * the model when it turns. Pointing at a part lights up the part and its tag; pointing at a tag
 * lights up all its parts. Not shown for the finished model (step 0).
 */
import * as THREE from 'three';
import type { Viewer } from './viewer';

interface Piece { mesh: THREE.Mesh; anchor: THREE.Vector3; line: SVGLineElement; dot: SVGCircleElement }
interface Tag { code: string; ids: number[]; pieces: Piece[]; el: HTMLDivElement; w: number; h: number }

const SVG = 'http://www.w3.org/2000/svg';
const GAP = 6;        // between stacked tags (px)
const OFFSET = 28;    // tag column distance from the step's parts (px)
const EDGE = 12;      // keep clear of the canvas edges (px)
const TOP = 56, BOTTOM = 64; // keep clear of the view tabs and the zoom cluster (px)

export class StepTags {
  viewer: Viewer;
  layer: HTMLDivElement;
  svg: SVGSVGElement;
  tags: Tag[] = [];
  /** the lit tag and the parts lit with it */
  hot: { tag: Tag; ids: number[] } | null = null;
  color: string;
  title: (name: string) => string;
  ray = new THREE.Raycaster();
  onMove: (e: PointerEvent) => void;
  onLeave: () => void;

  constructor(viewer: Viewer, { title }: { title: (name: string) => string }) {
    this.viewer = viewer;
    this.title = title;
    this.color = getComputedStyle(viewer.el).getPropertyValue('--color-blue-default').trim() || '#3f81ea';
    this.layer = document.createElement('div');
    this.layer.className = 'step-tags';
    this.svg = document.createElementNS(SVG, 'svg');
    this.svg.classList.add('step-tag-lines');
    this.layer.appendChild(this.svg);
    viewer.el.appendChild(this.layer);

    const canvas = viewer.renderer.domElement;
    this.onMove = (e) => {
      if (!this.tags.length || e.buttons) { this.setHot(null); return; }
      const r = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(ndc, viewer.camera);
      const hit = this.ray.intersectObjects(this.tags.flatMap((t) => t.pieces.map((p) => p.mesh)), false)[0];
      const id = hit ? (hit.object.userData.id as number) : null;
      const tag = id == null ? null : this.tags.find((t) => t.ids.includes(id)) ?? null;
      this.setHot(tag && { tag, ids: [id!] });
    };
    this.onLeave = () => this.setHot(null);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerleave', this.onLeave);
    viewer.onFrame = () => this.layout();
  }

  /** after a new model or a new step: one tag per code of the step */
  update() {
    this.setHot(null);
    for (const t of this.tags) { t.el.remove(); for (const p of t.pieces) { p.line.remove(); p.dot.remove(); } }
    this.tags = [];
    const n = this.viewer.step;
    if (!n) return;
    const byCode = new Map<string, Tag>();
    for (const mesh of this.viewer.meshes) {
      if (mesh.userData.step !== n) continue;
      const code = mesh.userData.code as string;
      let tag = byCode.get(code);
      if (!tag) {
        const el = document.createElement('div');
        el.className = 'step-tag';
        el.title = this.title(mesh.userData.name);
        this.layer.appendChild(el);
        tag = { code, ids: [], pieces: [], el, w: 0, h: 0 };
        el.addEventListener('pointerenter', () => this.setHot({ tag: tag!, ids: tag!.ids }));
        el.addEventListener('pointerleave', () => this.setHot(null));
        byCode.set(code, tag);
        this.tags.push(tag);
      }
      mesh.geometry.computeBoundingBox();
      const anchor = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
      const line = document.createElementNS(SVG, 'line');
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('r', '2.5');
      this.svg.append(line, dot);
      tag.ids.push(mesh.userData.id);
      tag.pieces.push({ mesh, anchor, line, dot });
    }
    for (const t of this.tags) {
      t.el.textContent = t.pieces.length > 1 ? `${t.code} ×${t.pieces.length}` : t.code;
      t.w = t.el.offsetWidth; t.h = t.el.offsetHeight;
    }
    this.layout();
  }

  setHot(hot: { tag: Tag; ids: number[] } | null) {
    if (hot?.tag === this.hot?.tag && hot?.ids.join() === this.hot?.ids.join()) return;
    this.hot = hot;
    for (const t of this.tags) {
      t.el.classList.toggle('hot', t === hot?.tag);
      for (const p of t.pieces) {
        const on = t === hot?.tag && hot.ids.includes(p.mesh.userData.id);
        p.line.classList.toggle('hot', on);
        p.dot.classList.toggle('hot', on);
      }
    }
    this.viewer.setHover(hot ? hot.ids : null, this.color);
    this.viewer.renderer.domElement.style.cursor = hot ? 'pointer' : '';
  }

  // project the anchors, split the tags between a left and a right column, stack and clamp them
  layout() {
    const [w, h] = this.viewer.size;
    if (!this.tags.length || !w) return;
    const cam = this.viewer.camera, v = new THREE.Vector3();
    const screen = (p: THREE.Vector3): [number, number] => { v.copy(p).project(cam); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; };
    // the step's parts on screen: the columns stand either side of them
    const box = new THREE.Box3();
    for (const t of this.tags) for (const p of t.pieces) box.expandByObject(p.mesh);
    let l = Infinity, r = -Infinity;
    for (let i = 0; i < 8; i++) {
      const [x] = screen(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
      l = Math.min(l, x); r = Math.max(r, x);
    }
    const placed = this.tags.map((t) => {
      const pts = t.pieces.map((p) => screen(p.anchor.clone().applyMatrix4(p.mesh.matrixWorld)));
      const ax = pts.reduce((s, q) => s + q[0], 0) / pts.length, ay = pts.reduce((s, q) => s + q[1], 0) / pts.length;
      return { t, pts, ax, ay, y: ay, left: false };
    });
    // the left half of the tags (by where their parts are) go left, the rest right
    [...placed].sort((a, b) => a.ax - b.ax).forEach((p, i, all) => { p.left = all.length === 1 ? p.ax < (l + r) / 2 : i < all.length / 2; });
    for (const left of [true, false]) {
      const col = placed.filter((p) => p.left === left).sort((a, b) => a.ay - b.ay);
      if (!col.length) continue;
      const stack = () => {
        for (let i = 0; i < col.length; i++) {
          const min = i ? col[i - 1].y + (col[i - 1].t.h + col[i].t.h) / 2 + GAP : TOP + col[i].t.h / 2;
          col[i].y = Math.max(col[i].y, min);
        }
      };
      // stack downwards without overlaps, move the column up if it runs off the bottom, stack again
      stack();
      const last = col[col.length - 1], over = last.y + last.t.h / 2 - (h - BOTTOM);
      if (over > 0) for (const p of col) p.y -= over;
      stack();
      for (const p of col) {
        const { t } = p;
        const x = left ? Math.max(EDGE, l - OFFSET - t.w) : Math.min(w - EDGE - t.w, r + OFFSET);
        t.el.style.transform = `translate(${x}px, ${p.y - t.h / 2}px)`;
        const ex = left ? x + t.w : x;
        t.pieces.forEach((piece, i) => {
          const [px, py] = p.pts[i];
          piece.line.setAttribute('x1', String(ex)); piece.line.setAttribute('y1', String(p.y));
          piece.line.setAttribute('x2', String(px)); piece.line.setAttribute('y2', String(py));
          piece.dot.setAttribute('cx', String(px)); piece.dot.setAttribute('cy', String(py));
        });
      }
    }
  }

  dispose() {
    const canvas = this.viewer.renderer.domElement;
    canvas.removeEventListener('pointermove', this.onMove);
    canvas.removeEventListener('pointerleave', this.onLeave);
    this.viewer.onFrame = undefined;
    this.layer.remove();
  }
}

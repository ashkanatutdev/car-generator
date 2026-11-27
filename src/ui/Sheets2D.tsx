import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { sheetLayers } from '../geom/svg';
import type { GenerateResult, SheetLayout } from '../types';
import { t } from '../i18n';

/** what the zoom cluster drives, in the 2D and the 3D view alike */
export interface ZoomHandle { zoomBy: (f: number) => void; zoomTo: (z: number) => void; fit: () => void }

const PX_PER_MM = 96 / 25.4; // 100 % = real size on a 96 dpi screen
const GAP = 24; // mm between sheets

export function sheetGrid(sheets: SheetLayout[]) {
  const n = sheets.length, cols = Math.max(1, Math.ceil(Math.sqrt(n)));
  const w = sheets[0]?.w || 300, h = sheets[0]?.h || 300;
  const pos = sheets.map((_, i): [number, number] => [(i % cols) * (w + GAP), Math.floor(i / cols) * (h + GAP + 10) + 10]);
  const rows = Math.ceil(n / cols);
  return { pos, W: cols * w + (cols - 1) * GAP, H: rows * (h + GAP + 10) - GAP };
}

export function sheetsMarkup(result: GenerateResult | null, labels: boolean) {
  if (!result?.sheets.length) return { html: '', W: 0, H: 0 };
  const byId = new Map(result.parts.map((p) => [p.id, p]));
  const g = sheetGrid(result.sheets);
  const out: string[] = [];
  result.sheets.forEach((s, i) => {
    const [x, y] = g.pos[i];
    const L = sheetLayers(s, byId, { labels });
    out.push(`<g transform="translate(${x} ${y})">`,
      `<text x="0" y="-3" class="sheet-name">${i + 1}</text>`,
      `<rect class="sheet" width="${s.w}" height="${s.h}" />`,
      `<path class="engr" d="${L.engrave.join('')}" />`,
      `<path class="cut" d="${L.holes.join('')}${L.outlines.join('')}" />`,
      `</g>`);
  });
  return { html: out.join(''), W: g.W, H: g.H };
}

interface Sheets2DProps { result: GenerateResult; labels: boolean; onZoom?: (zoom: number) => void }

export const Sheets2D = forwardRef<ZoomHandle, Sheets2DProps>(function Sheets2D({ result, labels, onZoom }, ref) {
  const stage = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const view = useRef({ z: 0.3, x: 0, y: 0, fitted: false });
  const { html, W, H } = useMemo(() => sheetsMarkup(result, labels), [result, labels]);

  const apply = () => {
    const v = view.current;
    if (board.current) board.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
    onZoom?.(v.z);
  };
  const fit = () => {
    const el = stage.current;
    if (!el || !W) return;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const cw = W * PX_PER_MM, ch = H * PX_PER_MM;
    const z = Math.min((r.width - 80) / cw, (r.height - 140) / ch);
    view.current = { z, x: (r.width - cw * z) / 2, y: (r.height - ch * z) / 2 + 10, fitted: true };
    apply();
  };
  const zoomAt = (f: number, px: number, py: number) => {
    const v = view.current;
    const z = Math.min(8, Math.max(0.05, v.z * f));
    const k = z / v.z;
    view.current = { ...v, z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    apply();
  };
  const centre = (): [number, number] => {
    const r = stage.current!.getBoundingClientRect();
    return [r.width / 2, r.height / 2];
  };
  useImperativeHandle(ref, () => ({
    zoomBy: (f: number) => zoomAt(f, ...centre()),
    zoomTo: (z: number) => zoomAt(z / view.current.z, ...centre()),
    fit,
  }));

  // refit when the sheet layout changes size; keep the view otherwise
  const lastSize = useRef('');
  useEffect(() => {
    const key = `${W}x${H}`;
    if (key !== lastSize.current) { lastSize.current = key; fit(); } else apply();
  }, [W, H]);

  useEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => { if (!view.current.fitted) fit(); });
    ro.observe(el);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    let pan: { x: number; y: number; vx: number; vy: number } | null = null;
    const down = (e: PointerEvent) => { pan = { x: e.clientX, y: e.clientY, vx: view.current.x, vy: view.current.y }; el.setPointerCapture(e.pointerId); el.dataset.panning = ''; };
    const move = (e: PointerEvent) => {
      if (!pan) return;
      view.current = { ...view.current, x: pan.vx + e.clientX - pan.x, y: pan.vy + e.clientY - pan.y };
      apply();
    };
    const up = () => { pan = null; delete el.dataset.panning; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, []);

  return (
    <div className="gen-canvas-stage sheets-stage" ref={stage}>
      <div className="sheets-board" ref={board} style={{ width: W * PX_PER_MM, height: H * PX_PER_MM }}>
        <svg className="sheets-svg" viewBox={`0 0 ${W} ${H}`} width={W * PX_PER_MM} height={H * PX_PER_MM}
          role="img" aria-label={t('cutSheets')} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
});

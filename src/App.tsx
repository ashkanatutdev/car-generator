import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { CARS } from './cars/index';
import { THUMBS } from './cars/thumbs';
import { clampSize, optionDefaults } from './generate';
import { fitTest, FIT_TEST_MARK } from './fittest';
import { sheetSVG, sheetsSVG } from './geom/svg';
import { onExport, toast, setLocalToast, onPlatform, type ExportFile } from './atomm';
import { PropCard, Segmented, Switch, Select, NumberField, Slider, Row, Icon } from './ui/controls';
import { Sheets2D, type ZoomHandle } from './ui/Sheets2D';
import { Preview3D } from './ui/Preview3D';
import { ExportView } from './ui/ExportView';
import { TipsDialog } from './ui/TipsDialog';
import { MATERIALS, materialById, finishById } from './materials';
import { swatchURL } from './view3d/textures';
import { t, carText, sizeLabel as sizeText, optionName, paintName, partName, materialName, finishName } from './i18n';
import type { WorkerRequest, WorkerResponse } from './worker';
import type { GenerateResult, CarModel, Options, OptionValue } from './types';

type View = '2d' | '3d' | 'export';
type Units = 'mm' | 'in';
interface Cfg {
  t: number; kerf: number; material: string; finish: string; size: number;
  /** a SHEETS value; sw and sh hold the custom size */
  sheet: string; sw: number; sh: number; gap: number; labels: boolean; opt: Options;
  /** painted look and its colours per paint group (preview only) */
  painted: boolean; colors: Record<string, string>; manual: boolean;
}
type Result = GenerateResult & { mid: string };

// the kit is made for 3 mm sheets only
export const THICKNESS = 3;
const SHEETS = [
  { value: '300x300', label: '300 × 300', w: 300, h: 300 },
  { value: 'a4', label: 'A4 297 × 210', w: 297, h: 210 },
  { value: 'a3', label: 'A3 420 × 297', w: 420, h: 297 },
  { value: '400x400', label: '400 × 400', w: 400, h: 400 },
  { value: '600x300', label: '600 × 300', w: 600, h: 300 },
  { value: 'custom', label: 'Custom', w: 0, h: 0 },
];
const MARGIN = 5;

function defaults(m: CarModel): Cfg {
  return { t: THICKNESS, kerf: 0.1, material: 'plywood', finish: 'basswood', size: m.defaultSize, sheet: '300x300', sw: 300, sh: 300, gap: 2, labels: true, opt: optionDefaults(m), painted: false, colors: {}, manual: true };
}

export default function App() {
  const [mid, setMid] = useState(CARS[0].id);
  const m = CARS.find((x) => x.id === mid)!;
  const [cfg, setCfg] = useState(() => defaults(m));
  const [units, setUnits] = useState<Units>('mm');
  const [view, setView] = useState<View>('3d');
  const [step, setStep] = useState(0);
  const [railOpen, setRailOpen] = useState(true);
  const [tips, setTips] = useState(false);
  const [roll, setRoll] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const zoomLabel = useRef<HTMLSpanElement>(null);
  const view2d = useRef<ZoomHandle>(null);
  const view3d = useRef<ZoomHandle>(null);

  const set = <K extends keyof Cfg>(k: K, v: Cfg[K]) => setCfg((c) => ({ ...c, [k]: v }));
  const setOpt = (k: string, v: OptionValue) => setCfg((c) => ({ ...c, opt: { ...c.opt, [k]: v } }));

  const mat = materialById(cfg.material);
  const finish = finishById(mat, cfg.finish);
  // painted look: wood and MDF only (paint on acrylic hides the point of acrylic)
  const canPaint = !!m.paint && mat.id !== 'acrylic';
  const colorsKey = JSON.stringify(cfg.colors);
  const paint = useMemo(() => (canPaint && cfg.painted
    ? Object.fromEntries(m.paint!.groups.map((g) => [g.key, cfg.colors[g.key] || g.color]))
    : null), [canPaint, cfg.painted, colorsKey, m]);
  const setColor = (k: string, v: string) => setCfg((c) => ({ ...c, colors: { ...c.colors, [k]: v } }));
  const sheetDef = SHEETS.find((s) => s.value === cfg.sheet)!;
  const sheet = cfg.sheet === 'custom' ? { w: cfg.sw, h: cfg.sh } : { w: sheetDef.w, h: sheetDef.h };
  const range = clampSize(m, cfg.t, cfg.size, sheet, MARGIN);
  const sizeInvalid = cfg.size < range.lo || cfg.size > range.hi;

  // Config -> geometry in a worker, debounced so dragging a value does not rebuild on every frame
  const worker = useRef<Worker | null>(null);
  const reqId = useRef(0);
  useEffect(() => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<WorkerResponse>) => {
      if (e.data.id !== reqId.current) return; // a newer request is on its way
      if (e.data.error) { toast(e.data.error, 'error'); return; }
      setResult(e.data.result!);
    };
    worker.current = w;
    return () => w.terminate();
  }, []);
  useEffect(() => {
    const id = setTimeout(() => {
      if (!range.fits) { setResult(null); return; }
      reqId.current += 1;
      worker.current!.postMessage({
        id: reqId.current, mid,
        args: { t: cfg.t, kerf: cfg.kerf, size: range.size, sheet, opt: cfg.opt, labels: cfg.labels, margin: MARGIN, gap: cfg.gap },
      } satisfies WorkerRequest);
    }, 150);
    return () => clearTimeout(id);
  }, [mid, cfg.t, cfg.kerf, range.size, range.fits, sheet.w, sheet.h, cfg.opt, cfg.labels, cfg.gap]);

  const mName = carText(m.id).name(m.name), sizeLabel = sizeText();

  // assembly steps, each with its parts grouped by code (in build order) and how many of each
  const steps = useMemo(() => {
    if (!result) return [];
    const map = new Map<number, Map<string, { code: string; name: string; qty: number }>>();
    for (const p of result.parts) {
      if (!map.has(p.step)) map.set(p.step, new Map());
      const groups = map.get(p.step)!, g = groups.get(p.code);
      if (g) g.qty += 1; else groups.set(p.code, { code: p.code, name: p.name, qty: 1 });
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([s, groups]) => ({ s, parts: [...groups.values()] }));
  }, [result]);
  const current = step ? steps.find((x) => x.s === step) : undefined;
  useEffect(() => { setStep(0); }, [mid]);

  const fit = useMemo(() => fitTest({ t: cfg.t, kerf: cfg.kerf }), [cfg.t, cfg.kerf]);

  // every sheet and the fit test side by side in one SVG: the only file for Open in Studio,
  // and also part of the download
  const studioFile = useCallback((): ExportFile | null => {
    if (!result) return null;
    const byId = new Map(result.parts.map((p) => [p.id, p]));
    const fById = new Map(fit.parts.map((p) => [p.id, p]));
    const svg = sheetsSVG([
      ...result.sheets.map((s) => ({ sheet: s, partsById: byId, opts: { labels: cfg.labels } })),
      { sheet: fit.sheet, partsById: fById, opts: { labels: false }, optional: FIT_TEST_MARK },
    ]);
    const base = `${m.id}-${cfg.material}-${cfg.t}mm-${Math.round(range.size)}mm`;
    return { filename: `${base}.svg`, blob: new Blob([svg], { type: 'image/svg+xml' }) };
  }, [result, fit, cfg.labels, cfg.t, cfg.material, m, range.size]);

  const files = useCallback(async (): Promise<ExportFile[]> => {
    if (!result) return [];
    const byId = new Map(result.parts.map((p) => [p.id, p]));
    const base = `${m.id}-${cfg.material}-${cfg.t}mm-${Math.round(range.size)}mm`;
    const out = result.sheets.map((s, i) => ({
      filename: `${base}-sheet-${i + 1}.svg`,
      blob: new Blob([sheetSVG(s, byId, { labels: cfg.labels })], { type: 'image/svg+xml' }),
    }));
    const fById = new Map(fit.parts.map((p) => [p.id, p]));
    const fitName = `${m.id}-${cfg.t}mm-fit-test.svg`;
    out.push({ filename: fitName, blob: new Blob([sheetSVG(fit.sheet, fById, { labels: false })], { type: 'image/svg+xml' }) });
    // first, because Atomm names the zip after the first file: <base>.zip
    out.unshift(studioFile()!);
    if (cfg.manual) {
      // the manual travels with the cut files only: there is no other way to get it
      const { buildManual } = await import('./manual/manual');
      // the manual is in English
      const material = mat.id === 'mdf' ? `${finish.label} MDF` : `${finish.label} ${mat.label.toLowerCase()}`;
      const bytes = await buildManual(m, result, {
        base, fitName, material, t: cfg.t, sheet, size: range.size, sizeLabel: m.sizeLabel, labels: cfg.labels, finish, paint,
      });
      out.push({ filename: `${base}-manual.pdf`, blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }) });
    }
    return out;
  }, [result, fit, cfg.labels, cfg.t, cfg.manual, m, range.size, mat, finish, paint, sheet.w, sheet.h, studioFile]);

  const filesRef = useRef(files);
  filesRef.current = files;
  const studioRef = useRef(studioFile);
  studioRef.current = studioFile;
  const [hasSdk, setHasSdk] = useState(() => onPlatform());
  useEffect(() => {
    setLocalToast((msg) => { setToastMsg(msg); setTimeout(() => setToastMsg(null), 2000); });
    const ok = onExport(async ({ intent }) => {
      if (intent === 'openInStudio') {
        const one = studioRef.current();
        if (!one) throw new Error(t('nothingToExport'));
        return one;
      }
      const f = await filesRef.current();
      if (!f.length) throw new Error(t('nothingToExport'));
      return f;
    });
    setHasSdk(ok);
  }, []);

  const localDownload = async () => {
    const f = await files();
    f.forEach((x, i) => setTimeout(() => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(x.blob);
      a.download = x.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, i * 250));
    toast(t('exported', { n: f.length }));
  };

  const pick = (id: string) => {
    if (id === mid) return;
    const nm = CARS.find((x) => x.id === id)!;
    setMid(id);
    setCfg((c) => ({ ...c, size: Math.max(nm.minSize(c.t), Math.min(nm.defaultSize, nm.maxSize(sheet, MARGIN))), opt: optionDefaults(nm), colors: {} }));
  };
  const reset = () => { setCfg(defaults(m)); setStep(0); };

  const onZoom = useCallback((z: number) => { if (zoomLabel.current) zoomLabel.current.textContent = Math.round(z * 100) + '%'; }, []);
  const active = view === '2d' ? view2d : view === '3d' ? view3d : null;

  // the sheet's own look or the painted one: on the 3D view and in the Material card
  const paintToggle = canPaint ? (
    <Segmented label={t('painted')} value={cfg.painted ? 'painted' : 'sheet'} onChange={(v) => set('painted', v === 'painted')}
      options={[
        { value: 'sheet', label: materialName(mat.id) },
        {
          value: 'painted',
          label: (<>
            <span className="paint-dots" aria-hidden="true">
              {m.paint!.groups.slice(0, 4).map((g) => <i key={g.key} style={{ background: cfg.colors[g.key] || g.color }} />)}
            </span>
            {t('painted')}
          </>),
        },
      ]} />
  ) : null;

  const dims = m.footprint(range.size);
  const fmtLen = (mm: number) => (units === 'in' ? (mm / 25.4).toFixed(1) + ' in' : Math.round(mm) + ' mm');

  return (
    <div className="gen-app">
      <div className="gen-body">
        <aside className="gen-rail gen-rail-templates" aria-label={t('railCars')} hidden={!railOpen}>
          <div className="gen-rail-header">
            <span className="gen-rail-title">{t('railCars')}</span>
            <button type="button" className="btn-plate" aria-label={t('collapseCars')} onClick={() => setRailOpen(false)}>{Icon.panel}</button>
          </div>
          <div className="gen-rail-scroll">
            <div className="thumb-grid" role="listbox" aria-label={t('carList')}>
              {CARS.map((x) => (
                <button key={x.id} type="button" className="thumb" role="option" aria-selected={x.id === mid} onClick={() => pick(x.id)}>
                  <span className="thumb-card">{THUMBS[x.id]}</span>
                  <span className="thumb-label">{carText(x.id).name(x.name)}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        <main className="gen-canvas" aria-label={t('canvas')}>
          {!range.fits ? (
            <div className="gen-canvas-stage"><p className="gen-canvas-hint">{t('sheetTooSmall', { name: mName })}</p></div>
          ) : !result ? (
            <div className="gen-canvas-stage">
              <div className="gen-progress" aria-live="polite"><span className="stage">{t('building')}</span><span className="value">…</span><div className="gen-progress-bar" aria-hidden="true"><i style={{ '--progress': '60%' } as CSSProperties} /></div></div>
            </div>
          ) : view === '2d' ? (
            <Sheets2D ref={view2d} result={result} labels={cfg.labels} onZoom={onZoom} />
          ) : view === '3d' ? (
            <div className="gen-canvas-stage stage-3d-wrap">
              <Preview3D ref={view3d} result={result} modelKey={result.mid} step={step} finish={finish} paint={paint} roll={roll} onZoom={onZoom} />
            </div>
          ) : (
            <ExportView result={result} fit={fit} car={m} name={mName} cfg={cfg} size={range.size} />
          )}

          {!railOpen && (
            <button type="button" className="gen-rail-collapsed" onClick={() => setRailOpen(true)}>
              <span className="gen-rail-title">{t('railCars')}</span>{Icon.panel}
            </button>
          )}
          <div className="gen-canvas-top">
            <Segmented tabs label={t('view')} value={view} onChange={setView}
              options={[{ value: '2d', label: t('view2d') }, { value: '3d', label: t('view3d') }, { value: 'export', label: t('viewExport') }]} />
            <button type="button" className="btn-tips gen-tips" aria-label={t('tips')} onClick={() => setTips(true)}>{Icon.tips}<span className="gen-tips-label">{t('tips')}</span></button>
          </div>
          {active && result && <ZoomCluster target={active} labelRef={zoomLabel} />}
          {view === '3d' && result && (
            // the painted look, where people look at the model (the colours stay in the Material card), and the wheels turning
            <div className="gen-canvas-paint">
              {paintToggle}
              <button type="button" className="btn btn-secondary btn-roll" aria-pressed={roll} onClick={() => setRoll(!roll)}>{Icon.roll}{t('roll')}</button>
            </div>
          )}
        </main>

        <aside className="gen-rail gen-rail-params" aria-label={t('parameters')}>
          <div className="gen-params-header">
            <Segmented label={t('units')} value={units} onChange={setUnits} options={[{ value: 'mm', label: t('unitMm') }, { value: 'in', label: t('unitIn') }]} />
            <button type="button" className="btn btn-secondary" onClick={reset}>{Icon.reset}{t('reset')}</button>
          </div>
          <div className="gen-rail-scroll">
            <div className="gen-params-content">
              <PropCard title={mName}>
                <p className="field-note car-style">{carText(m.id).style(m.style)}</p>
                <Row label={sizeLabel} htmlFor="f-size">
                  <NumberField id="f-size" value={cfg.size} min={range.lo} max={Math.max(range.lo, range.hi)} step={1} units={units}
                    invalid={sizeInvalid} onChange={(v) => set('size', v)} />
                </Row>
                {sizeInvalid && <p className="field-note field-error">{t('sizeRange', { lo: fmtLen(range.lo), hi: fmtLen(range.hi) })}</p>}
                {m.options.map((o) => (
                  <Row key={o.key} label={optionName(o.key, o.label)} htmlFor={'o-' + o.key}>
                    {o.type === 'choice'
                      ? <Select id={'o-' + o.key} value={cfg.opt[o.key] as string} onChange={(v) => setOpt(o.key, v)} options={o.choices.map(([value, label]) => ({ value, label }))} />
                      : <Switch id={'o-' + o.key} checked={!!cfg.opt[o.key]} onChange={(v) => setOpt(o.key, v)} />}
                  </Row>
                ))}
              </PropCard>

              <PropCard title={t('material')}>
                <Row label={t('material')} htmlFor="f-mat">
                  <Select id="f-mat" value={cfg.material} onChange={(v) => {
                    const mt = materialById(v);
                    setCfg((c) => ({ ...c, material: v, finish: mt.finishes[0].id, kerf: mt.kerf }));
                  }} options={MATERIALS.map((x) => ({ value: x.id, label: materialName(x.id) }))} />
                </Row>
                <Row label={t('finish')}><span className="value">{finishName(finish.id, finish.label)}</span></Row>
                <div className="material-grid" role="group" aria-label={t('finish')}>
                  {mat.finishes.map((f) => (
                    <button key={f.id} type="button" className="material" aria-pressed={f.id === finish.id} aria-label={finishName(f.id, f.label)} title={finishName(f.id, f.label)}
                      onClick={() => set('finish', f.id)}>
                      <img src={swatchURL(f)} alt="" width="57" height="57" />
                    </button>
                  ))}
                </div>
                {paintToggle && <div className="paint-row">{paintToggle}</div>}
                {paint && (<>
                  {m.paint!.groups.map((g) => (
                    <Row key={g.key} label={paintName(g.key, g.label)} htmlFor={'c-' + g.key}>
                      <label className="swatch">
                        <i style={{ background: paint[g.key] }} />
                        <input id={'c-' + g.key} type="color" value={paint[g.key]} onChange={(e) => setColor(g.key, e.target.value)} />
                      </label>
                    </Row>
                  ))}
                  {Object.keys(cfg.colors).length > 0 && (
                    <button type="button" className="btn btn-secondary btn-block" onClick={() => set('colors', {})}>{Icon.reset}{t('defaultColours')}</button>
                  )}
                  <p className="field-note">{t('paintNote')}</p>
                </>)}
                <Row label={t('thickness')}><span className="value">{fmtLen(THICKNESS)}</span></Row>
                <Row label={t('kerf')} htmlFor="f-kerf">
                  <NumberField id="f-kerf" value={cfg.kerf} min={0} max={0.4} step={0.01} decimals={2} units={units} onChange={(v) => set('kerf', v)} />
                </Row>
                <p className="field-note">{t('kerfNote')}</p>
              </PropCard>

              <PropCard title={t('sheet')}>
                <Row label={t('sheetSize')} htmlFor="f-sheet">
                  <Select id="f-sheet" value={cfg.sheet} onChange={(v) => set('sheet', v)} options={SHEETS.map((s) => (s.value === 'custom' ? { ...s, label: t('sheetCustom') } : s))} />
                </Row>
                {cfg.sheet === 'custom' && (<>
                  <Row label={t('sheetWidth')} htmlFor="f-sw"><NumberField id="f-sw" value={cfg.sw} min={100} max={1500} units={units} onChange={(v) => set('sw', v)} /></Row>
                  <Row label={t('sheetHeight')} htmlFor="f-shh"><NumberField id="f-shh" value={cfg.sh} min={100} max={1500} units={units} onChange={(v) => set('sh', v)} /></Row>
                </>)}
                <Row label={t('spacing')} htmlFor="f-gap"><NumberField id="f-gap" value={cfg.gap} min={1} max={10} step={0.5} decimals={1} units={units} onChange={(v) => set('gap', v)} /></Row>
                <Row label={t('partCodes')} htmlFor="f-labels"><Switch id="f-labels" checked={cfg.labels} onChange={(v) => set('labels', v)} /></Row>
                <Row label={t('manual')} htmlFor="f-manual"><Switch id="f-manual" checked={cfg.manual} onChange={(v) => set('manual', v)} /></Row>
                {!range.fits && <div className="alert alert-warning" role="alert">{Icon.warn}<p>{t('sheetTooSmallAlert', { name: mName })}</p></div>}
              </PropCard>

              {steps.length > 0 && (
                <PropCard title={t('assembly')}>
                  <Row label={t('step')} htmlFor="f-step">
                    <Slider id="f-step" value={step ? steps.findIndex((x) => x.s === step) + 1 : 0} min={0} max={steps.length} onChange={(v) => { setStep(v ? steps[v - 1].s : 0); if (view !== '3d') setView('3d'); }}
                      display={step ? `${steps.findIndex((x) => x.s === step) + 1} / ${steps.length}` : t('stepAll')} />
                  </Row>
                  {current
                    ? (
                      <ul className="step-parts" aria-label={t('stepParts')}>
                        {current.parts.map((g) => (
                          <li key={g.code}><b>{g.code}</b><span>{partName(g.name)}</span>{g.qty > 1 && <span className="step-qty">×{g.qty}</span>}</li>
                        ))}
                      </ul>
                    )
                    : <p className="field-note">{t('stepNote')}</p>}
                </PropCard>
              )}

              {result && (
                <PropCard title={t('summary')}>
                  <Row label={t('finishedSize')}><span className="value">{fmtLen(dims[0])} × {fmtLen(dims[1])} × {fmtLen(dims[2])}</span></Row>
                  <Row label={t('parts')}><span className="value">{result.stats.parts}</span></Row>
                  <Row label={t('sheets')}><span className="value">{result.stats.sheets} × {fmtLen(sheet.w)} × {fmtLen(sheet.h)}</span></Row>
                  <Row label={t('cutLength')}><span className="value">{(result.stats.cutLength / 1000).toFixed(1)} m</span></Row>
                </PropCard>
              )}
            </div>
          </div>
          <div className="gen-rail-footer">
            {hasSdk
              ? <div data-atomm-export-button="" />
              : <button className="btn btn-primary btn-block" type="button" disabled={!result} onClick={localDownload}>{t('export')}</button>}
          </div>
        </aside>
      </div>
      <TipsDialog open={tips} onClose={() => setTips(false)} />
      {toastMsg && <div className="toast" role="status" data-show="">{toastMsg}</div>}
    </div>
  );
}

function ZoomCluster({ target, labelRef }: { target: RefObject<ZoomHandle>; labelRef: RefObject<HTMLSpanElement> }) {
  const [menu, setMenu] = useState(false);
  const trig = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);
  useEffect(() => {
    if (!menu) return;
    const r = trig.current!.getBoundingClientRect();
    setPos({ left: r.left, bottom: window.innerHeight - r.top + 4 });
    const close = (e: PointerEvent) => { if (!trig.current?.contains(e.target as Node)) setMenu(false); };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);
  return (
    <div className="gen-canvas-bottom">
      <div className="zoom-cluster" role="group" aria-label={t('zoom')}>
        <button type="button" aria-label={t('zoomOut')} onClick={() => target.current?.zoomBy(1 / 1.25)}>{Icon.minus}</button>
        <button type="button" ref={trig} aria-haspopup="true" aria-expanded={menu} onClick={() => setMenu(!menu)}><span ref={labelRef}>100%</span></button>
        <button type="button" aria-label={t('zoomIn')} onClick={() => target.current?.zoomBy(1.25)}>{Icon.plus}</button>
        <button type="button" aria-label={t('zoomFit')} onClick={() => target.current?.fit()}>{Icon.fit}<span className="tooltip" aria-hidden="true">{t('zoomFit')}</span></button>
      </div>
      {menu && pos && createPortal(
        <div className="select-list zoom-menu" role="menu" aria-label={t('zoomLevel')} style={{ position: 'fixed', left: pos.left, bottom: pos.bottom, zIndex: 3 }}>
          {[0.5, 0.75, 1, 2, 4].map((z) => (
            <button key={z} type="button" className="select-option" role="menuitem" onPointerDown={(e) => e.stopPropagation()}
              onClick={() => { target.current?.zoomTo(z); setMenu(false); }}>{z * 100}%</button>
          ))}
        </div>, document.body)}
    </div>
  );
}

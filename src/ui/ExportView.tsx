import { useMemo } from 'react';
import { sheetLayers, combinedLayout } from '../geom/svg';
import { FIT_TEST_MARK } from '../fittest';
import type { GenerateResult, CarModel, PartIR, SheetLayout } from '../types';
import { t } from '../i18n';

function SheetThumb({ sheet, parts, labels }: { sheet: SheetLayout; parts: PartIR[]; labels: boolean }) {
  const html = useMemo(() => {
    const byId = new Map(parts.map((p) => [p.id, p]));
    const L = sheetLayers(sheet, byId, { labels });
    return `<rect class="sheet" width="${sheet.w}" height="${sheet.h}"/><path class="engr" d="${L.engrave.join('')}"/><path class="cut" d="${L.holes.join('')}${L.outlines.join('')}"/>`;
  }, [sheet, parts, labels]);
  return <svg className="export-thumb sheets-svg" viewBox={`0 0 ${sheet.w} ${sheet.h}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}

// the all-in-one file: every sheet and the fit test side by side, as in the exported SVG
function AllInOneThumb({ result, fit, labels }: { result: GenerateResult; fit: { parts: PartIR[]; sheet: SheetLayout }; labels: boolean }) {
  const { html, w, h } = useMemo(() => {
    const byId = new Map(result.parts.map((p) => [p.id, p]));
    const fById = new Map(fit.parts.map((p) => [p.id, p]));
    const C = combinedLayout([
      ...result.sheets.map((s) => ({ sheet: s, partsById: byId, opts: { labels } })),
      { sheet: fit.sheet, partsById: fById, opts: { labels: false }, optional: FIT_TEST_MARK },
    ]);
    const html = C.sheets.map(({ x, y, w, h, layers: L }) =>
      `<rect class="sheet" x="${x}" y="${y}" width="${w}" height="${h}"/><path class="engr" d="${L.engrave.join('')}"/><path class="cut" d="${L.holes.join('')}${L.outlines.join('')}"/>`,
    ).join('') + `<path class="mark" d="${C.marks.join('')}"/>`;
    return { html, w: C.w, h: C.h };
  }, [result, fit, labels]);
  return <svg className="export-thumb export-wide-thumb sheets-svg" viewBox={`0 0 ${w} ${h}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}

// stand-in for the manual: it is built when the files are exported
function ManualThumb({ name }: { name: string }) {
  return (
    <svg className="export-thumb export-doc" viewBox="0 0 100 100" aria-hidden="true">
      <path className="doc-page" d="M25 8h38l14 14v70H25Z" />
      <path className="doc-fold" d="M63 8v14h14" />
      <text className="doc-title" x="51" y="38" textAnchor="middle">{name.length > 14 ? name.slice(0, 13) + '…' : name}</text>
      <path className="doc-lines" d="M33 50h36M33 57h36M33 64h24" />
      <rect className="doc-badge" x="33" y="74" width="22" height="10" rx="2" />
      <text className="doc-badge-text" x="44" y="81.6" textAnchor="middle">PDF</text>
    </svg>
  );
}

interface ExportViewProps {
  result: GenerateResult;
  fit: { parts: PartIR[]; sheet: SheetLayout };
  car: CarModel;
  /** the car's name in the current language */
  name: string;
  cfg: { material: string; t: number; labels: boolean; manual: boolean };
  size: number;
}

export function ExportView({ result, fit, car, name, cfg, size }: ExportViewProps) {
  const base = `${car.id}-${cfg.material}-${cfg.t}mm-${Math.round(size)}mm`;
  return (
    <div className="gen-canvas-stage export-stage">
      <div className="export-panel">
        <div className="export-grid">
          <figure className="export-file export-wide">
            <AllInOneThumb result={result} fit={fit} labels={cfg.labels} />
            <figcaption>{`${base}.svg`}<span>{t('allInOneCaption')}</span></figcaption>
          </figure>
          {result.sheets.map((s, i) => (
            <figure className="export-file" key={i}>
              <SheetThumb sheet={s} parts={result.parts} labels={cfg.labels} />
              <figcaption>{`${base}-sheet-${i + 1}.svg`}<span>{t('partsCount', { n: s.placements.length })}</span></figcaption>
            </figure>
          ))}
          <figure className="export-file">
            <SheetThumb sheet={fit.sheet} parts={fit.parts} labels={false} />
            <figcaption>{`${car.id}-${cfg.t}mm-fit-test.svg`}<span>{t('fitTest')}</span></figcaption>
          </figure>
          {cfg.manual && (
            <figure className="export-file">
              <ManualThumb name={name} />
              <figcaption>{`${base}-manual.pdf`}<span>{t('manualCaption')}</span></figcaption>
            </figure>
          )}
        </div>
        <p className="export-note">{t('exportNote')}</p>
      </div>
    </div>
  );
}

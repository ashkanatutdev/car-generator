// Animated pictures for the Tips dialog, drawn for its 480 x 267 media band. The motion is CSS
// (app.css, .tip-art); with reduced motion each picture rests on a still frame. Words come in
// translated through `labels`.
import type { ReactElement } from 'react';

export interface TipLabels {
  kerf: string; plywood: string; painted: string; export: string;
  /** slide 4: the Assembly card and the parts of its three steps */
  assembly: string; step: string; ground: string; wall: string; roof: string;
}

const W = 480, H = 267;

// ---------- 1: the fit test, three ways a tab meets its slot ----------
function FitColumn({ cx, slot, kind, label }: { cx: number; slot: number; kind: 'loose' | 'tight' | 'fit'; label: string }) {
  return (
    <g>
      <g className={`tip-post tip-post-${kind}`} style={{ transformOrigin: `${cx}px 188px` }}>
        <rect className="tip-wood" x={cx - 30} y="108" width="60" height="68" rx="2" />
        <path className="tip-burn" d={`M${cx - 30} 120H${cx + 30}`} />
        <rect className="tip-wood" x={cx - 8} y="174" width="16" height="14" />
      </g>
      <path className="tip-wood" d={`M${cx - 62} 176H${cx - slot / 2}V188H${cx + slot / 2}V176H${cx + 62}V200H${cx - 62}Z`} />
      <path className="tip-burn" d={`M${cx - 62} 194H${cx + 62}`} />
      <g className={`tip-badge tip-badge-${kind}`} transform={`translate(${cx} 226)`}>
        {kind === 'fit'
          ? (<><circle r="11" /><path d="M-5 0L-1.5 3.5L5 -3.5" className="tip-tick" /></>)
          : <text textAnchor="middle" dy="4">{label} {kind === 'loose' ? '+' : '−'}</text>}
      </g>
    </g>
  );
}

const fit = (l: TipLabels) => (
  <>
    <FitColumn cx={90} slot={26} kind="loose" label={l.kerf} />
    <FitColumn cx={240} slot={10} kind="tight" label={l.kerf} />
    <FitColumn cx={390} slot={16.5} kind="fit" label={l.kerf} />
  </>
);

// ---------- 2: one sheet, 3 mm; other thicknesses on the way ----------
const thickness = () => (
  <>
    <path className="tip-wood-top" d="M110 150H330L390 110H170Z" />
    <rect className="tip-wood" x="110" y="150" width="220" height="22" />
    <path className="tip-wood-side" d="M330 150L390 110V132L330 172Z" />
    <path className="tip-burn" d="M110 157.5H330M110 164.5H330" />
    <g className="tip-jaw">
      <rect className="tip-steel" x="190" y="86" width="40" height="10" rx="2" />
      <rect className="tip-steel" x="204" y="96" width="12" height="40" rx="1" />
    </g>
    <rect className="tip-steel" x="204" y="172" width="12" height="22" rx="1" />
    <rect className="tip-steel" x="190" y="194" width="40" height="10" rx="2" />
    <g className="tip-dim">
      <path d="M92 150V172M86 150H98M86 172H98" />
      <text x="80" y="165" textAnchor="end" className="tip-big">3 mm</text>
    </g>
    <g className="tip-soon" transform="translate(300 222)">
      {['4', '5', '6'].map((n, i) => (
        <g key={n} transform={`translate(${i * 52} 0)`}>
          <rect x="-22" y="-12" width="44" height="24" rx="12" />
          <text textAnchor="middle" dy="4">{n} mm</text>
        </g>
      ))}
      <g transform="translate(-44 0)" className="tip-clock"><circle r="9" /><path d="M0 -5V0L3.5 2.5" /></g>
    </g>
  </>
);

// ---------- 3: the same model in plywood and painted, with the switch ----------
function Facade({ painted }: { painted: boolean }) {
  const c = painted
    ? { wall: '#cdae80', trim: '#a9875c', roof: '#a65c3e', tower: '#cdae80', clock: '#ece7dc', gold: '#c9a44e', base: '#bab1a1', window: '#55606a', door: '#6f5a3f' }
    : { wall: '#e8d2ae', trim: '#c9a678', roof: '#d9bd8e', tower: '#e8d2ae', clock: '#f1e4c8', gold: '#c9a678', base: '#d9c29a', window: '#c9a678', door: '#c9a678' };
  return (
    <g>
      <rect x="150" y="196" width="180" height="10" fill={c.base} />
      <rect x="160" y="120" width="160" height="76" fill={c.wall} />
      <rect x="154" y="110" width="172" height="12" fill={c.trim} />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => <rect key={i} x={154 + i * 15.8} y="102" width="8" height="9" fill={c.trim} />)}
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${176 + i * 28} 160V148A6 6 0 0 1 ${188 + i * 28} 148V160Z`} fill={c.window} />)}
      <path d="M232 196V180A8 8 0 0 1 248 180V196Z" fill={c.door} />
      <rect x="262" y="40" width="30" height="72" fill={c.tower} />
      <rect x="256" y="32" width="42" height="10" fill={c.trim} />
      <circle cx="277" cy="72" r="8" fill={c.clock} stroke={c.gold} strokeWidth="2.5" />
      <path d="M266 32L277 16L288 32Z" fill={c.roof} />
    </g>
  );
}

const painted = (l: TipLabels) => (
  <>
    <Facade painted={false} />
    <g className="tip-paint-layer"><Facade painted /></g>
    {/* the real switch, so it fits any language: its two looks take turns, in step with the model */}
    <foreignObject x="40" y="210" width="400" height="34">
      <div className="tip-seg-wrap">
        <div className="segmented tip-seg">
          <span className="tip-seg-a">{l.plywood}</span>
          <span className="tip-seg-b"><span className="paint-dots"><i style={{ background: '#cdae80' }} /><i style={{ background: '#a65c3e' }} /><i style={{ background: '#c9a44e' }} /></span>{l.painted}</span>
        </div>
      </div>
    </foreignObject>
  </>
);

// ---------- 4: the Assembly steps as a manual: slider, parts list, tags on the model, hover ----------
const steps = (l: TipLabels) => (
  <>
    <foreignObject x="20" y="58" width="196" height="150">
      <div className="prop-card tip4-card">
        <div className="tip4-title">{l.assembly}</div>
        <div className="tip4-row">
          <span>{l.step}</span>
          <span className="tip4-slider"><i className="tip4-fill" /><b className="tip4-thumb" /></span>
          <span className="tip4-count"><em className="tip4-s1">1 / 3</em><em className="tip4-s2">2 / 3</em><em className="tip4-s3">3 / 3</em></span>
        </div>
        <div className="tip4-lists">
          <ul className="step-parts tip4-s1"><li><b>P0</b><span>{l.ground}</span></li></ul>
          <ul className="step-parts tip4-s2">
            <li><b className="tip4-hot-code">B1</b><span>{l.wall}</span><span className="step-qty">×2</span></li>
            <li><b>B2</b><span>{l.wall}</span><span className="step-qty">×2</span></li>
          </ul>
          <ul className="step-parts tip4-s3"><li><b>R1</b><span>{l.roof}</span></li></ul>
        </div>
      </div>
    </foreignObject>
    <g transform="translate(0 6)">
      <path className="tip-wood" d="M290 196L360 220L430 196L360 172Z" />
      <path className="tip-wood-side" d="M290 196V203L360 227V220ZM430 196V203L360 227V220Z" />
      <g className="tip4-walls">
        <path className="tip-wood tip4-wall-hot" d="M316 190L360 206V136L316 120Z" />
        <path className="tip-wood-side" d="M360 206L404 190V120L360 136Z" />
      </g>
      <g className="tip4-roof">
        <path className="tip-wood-top" d="M316 120L360 136L360 72Z" />
        <path className="tip-wood-side" d="M360 136L404 120L360 72Z" />
      </g>
      <g className="tip4-s1 tip4-tags"><path d="M288 228L330 214" /><circle cx="330" cy="214" r="2.5" /><g transform="translate(266 228)"><rect x="-18" y="-11" width="36" height="22" rx="4" /><text textAnchor="middle" dy="4">P0</text></g></g>
      <g className="tip4-s2 tip4-tags">
        <g className="tip4-hot-line"><path d="M284 150L338 164" /><circle cx="338" cy="164" r="2.5" /></g>
        <g className="tip4-hot-tag" transform="translate(262 150)"><rect x="-18" y="-11" width="36" height="22" rx="4" /><text textAnchor="middle" dy="4">B1</text></g>
        <path d="M436 150L382 164" /><circle cx="382" cy="164" r="2.5" />
        <g transform="translate(458 150)"><rect x="-18" y="-11" width="36" height="22" rx="4" /><text textAnchor="middle" dy="4">B2</text></g>
      </g>
      <g className="tip4-s3 tip4-tags"><path d="M436 92L372 104" /><circle cx="372" cy="104" r="2.5" /><g transform="translate(458 92)"><rect x="-18" y="-11" width="36" height="22" rx="4" /><text textAnchor="middle" dy="4">R1</text></g></g>
      <path className="tip4-cursor" d="M0 0L0 16L4.5 12L8 19L11 17.5L7.5 11L13 11Z" />
    </g>
  </>
);

// ---------- 5: pick, export, build ----------
const process = (l: TipLabels) => (
  <>
    <g className="tip-scene tip-scene-1">
      {[[150, 52], [246, 52], [150, 134], [246, 134]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <rect className={i === 1 ? 'tip-card tip-card-pick' : 'tip-card'} width="84" height="72" rx="6" />
          <path d={['M28 64L38 22H46L56 64Z', 'M34 64V26H50V64ZM32 26L42 12L52 26Z', 'M20 64V40H64V64ZM18 40L42 26L66 40Z', 'M22 64L30 46H54L62 64ZM34 46L38 32H46L50 46Z'][i]} className="tip-mono" />
        </g>
      ))}
      <path className="tip-cursor" d="M0 0L0 16L4.5 12L8 19L11 17.5L7.5 11L13 11Z" />
    </g>
    <g className="tip-scene tip-scene-2">
      <g transform="translate(240 186)">
        <rect className="tip-btn" x="-64" y="-17" width="128" height="34" rx="6" />
        <text className="tip-btn-label" textAnchor="middle" dy="5">{l.export}</text>
      </g>
      {[['SVG', -90], ['SVG', 0], ['PDF', 90]].map(([kind, dx], i) => (
        <g key={i} className={`tip-file tip-file-${i + 1}`} style={{ ['--dx' as string]: `${dx}px` }}>
          <path className="tip-file-page" d="M222 60H250L262 72V112H222Z" />
          <path className="tip-file-fold" d="M250 60V72H262" />
          <text className={kind === 'PDF' ? 'tip-file-kind tip-file-pdf' : 'tip-file-kind'} x="242" y="98" textAnchor="middle">{kind}</text>
        </g>
      ))}
    </g>
    <g className="tip-scene tip-scene-3">
      <path className="tip-wood-top" d="M150 196L240 166L330 196L240 226Z" />
      <g className="tip-piece tip-piece-1"><path className="tip-wood" d="M196 186V120L240 106V172Z" /><path className="tip-wood-side" d="M240 106L284 120V186L240 172Z" /></g>
      <g className="tip-piece tip-piece-2"><path className="tip-wood-top" d="M190 120L240 102L290 120L240 138Z" /></g>
      <g className="tip-piece tip-piece-3"><path className="tip-wood" d="M222 112L240 60L258 112Z" /></g>
      <g className="tip-done" transform="translate(320 92)"><circle r="14" /><path d="M-6 0L-2 4L6 -4" /></g>
    </g>
    <g className="tip-steps" transform="translate(240 248)">
      {[0, 1, 2].map((i) => <rect key={i} className={`tip-step tip-step-${i + 1}`} x={-34 + i * 24} y="-3" width="20" height="6" rx="3" />)}
    </g>
  </>
);

const ART: ((l: TipLabels) => ReactElement)[] = [fit, thickness, painted, steps, process];

export function TipArt({ n, labels }: { n: number; labels: TipLabels }) {
  return (
    <svg className="tip-art" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {ART[n](labels)}
    </svg>
  );
}

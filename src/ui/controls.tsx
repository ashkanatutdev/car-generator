import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

export const Icon = {
  chevron: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>,
  reset: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.5-3.6M3 3v3h3" /></svg>,
  panel: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M6 3v10" /></svg>,
  minus: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8" /></svg>,
  plus: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 4v8M4 8h8" /></svg>,
  fit: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>,
  close: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>,
  tips: <svg className="icon icon-20" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 15.5h5M8.5 17.8h3M10 2.2a5 5 0 0 1 3 9c-.6.5-.9 1.1-.9 1.8H7.9c0-.7-.3-1.3-.9-1.8a5 5 0 0 1 3-9Z" /></svg>,
  info: <svg className="icon icon-20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5" /><path d="M10 9.2v4.6M10 6.6h.01" /></svg>,
  roll: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" /><circle cx="8" cy="8" r="1.6" /><path d="M8 2.5v3.9M8 9.6v3.9M2.5 8h3.9M9.6 8h3.9" /></svg>,
  warn: <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5 14 13H2Z" /><path d="M8 6.5v3M8 11.2h.01" /></svg>,
};

export function PropCard({ title, children, open: open0 = true }: { title: ReactNode; children?: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(open0);
  const id = useId();
  return (
    <section className="prop-card" aria-labelledby={id + 'h'}>
      <button type="button" className="prop-card-header" id={id + 'h'} aria-expanded={open} aria-controls={id + 'b'} onClick={() => setOpen(!open)}>
        {title}{Icon.chevron}
      </button>
      <div className="prop-card-body" id={id + 'b'} hidden={!open}>{children}</div>
    </section>
  );
}

export interface Choice<T extends string = string> { value: T; label: string }

export function Segmented<T extends string>({ label, options, value, onChange, tabs = false }: { label: string; options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; tabs?: boolean }) {
  return (
    <div className={'segmented' + (tabs ? ' segmented-tabs' : '')} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <span className="switch">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" aria-hidden="true" />
      <span className="knob" aria-hidden="true" />
    </span>
  );
}

export function Select({ id, value, options, onChange }: { id: string; value: string; options: Choice[]; onChange: (v: string) => void }) {
  return (
    <span className="select-field">
      <select className="select" id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {Icon.chevron}
    </span>
  );
}

/*
 * Numeric field holding its value in mm. Drag sideways to change (Shift x10, Alt fine), click to type.
 * The unit toggle only changes what is displayed.
 */
export function NumberField({ id, value, onChange, min, max, step = 1, units = 'mm', decimals = 0, invalid, unitLabel }: {
  id: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number;
  units?: string; decimals?: number; invalid?: boolean; unitLabel?: string;
}) {
  const toDisp = (v: number) => (units === 'in' ? v / 25.4 : v);
  const fromDisp = (v: number) => (units === 'in' ? v * 25.4 : v);
  const dec = units === 'in' ? Math.max(2, decimals) : decimals;
  const fmt = (v: number) => toDisp(v).toFixed(dec);
  const [text, setText] = useState(fmt(value));
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null);
  useEffect(() => { if (!editing) setText(fmt(value)); }, [value, units, editing]);

  const commit = (raw: string) => {
    const n = parseFloat(String(raw).replace(',', '.'));
    if (!Number.isFinite(n)) { setText(fmt(value)); return; }
    onChange(Math.min(max, Math.max(min, fromDisp(n))));
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (editing) return;
    drag.current = { x: e.clientX, v: value, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 3) d.moved = true;
    if (!d.moved) return;
    const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    const v = Math.min(max, Math.max(min, d.v + Math.round(dx / 2) * step * k));
    onChange(Number(v.toFixed(Math.max(decimals, 2))));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) { setEditing(true); requestAnimationFrame(() => { ref.current?.focus(); ref.current?.select(); }); }
  };
  return (
    <span className="input-number" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
      <input
        ref={ref} id={id} value={text} inputMode="decimal" data-drag="" readOnly={!editing}
        aria-invalid={invalid || undefined}
        onChange={(e) => setText(e.target.value)}
        onFocus={() => setEditing(true)}
        onBlur={(e) => { setEditing(false); commit(e.target.value); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setText(fmt(value)); e.currentTarget.blur(); }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const k = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
            onChange(Math.min(max, Math.max(min, value + step * k)));
          }
        }}
      />
      <span className="unit">{unitLabel ?? units}</span>
    </span>
  );
}

export function Slider({ id, value, min, max, step = 1, onChange, display }: { id: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; display?: ReactNode }) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div className="control">
      <input id={id} className="slider" type="range" min={min} max={max} step={step} value={value}
        style={{ '--fill': pct + '%' } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="value">{display ?? value}</span>
    </div>
  );
}

export function Row({ label, htmlFor, children }: { label: ReactNode; htmlFor?: string; children?: ReactNode }) {
  return (
    <div className="field-row">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span className="field-label">{label}</span>}
      {children}
    </div>
  );
}

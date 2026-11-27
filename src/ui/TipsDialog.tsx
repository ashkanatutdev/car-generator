import { useEffect, useRef, useState } from 'react';
import { Icon } from './controls';
import { TipArt } from './TipsArt';
import { t, materialName, partName } from '../i18n';

const slides = () => ([1, 2, 3, 4, 5] as const).map((n) => ({ title: t(`tip${n}Title`), text: t(`tip${n}Text`) }));

export function TipsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const SLIDES = slides();
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(0);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) { setI(0); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog className="dialog" ref={ref} aria-labelledby="tips-title" onClose={onClose}>
      <div className="dialog-header">
        <span id="tips-title">{t('tipsTitle')}</span>{Icon.info}<span className="spacer" aria-hidden="true" />
        <span className="sr-only" aria-live="polite">{i + 1} / {SLIDES.length}</span>
        <button type="button" className="btn-icon btn-icon-sm" aria-label={t('close')} onClick={onClose}>{Icon.close}</button>
      </div>
      <div className="dialog-media tip-media">
        <TipArt key={i} n={i} labels={{
          kerf: t('kerf'), plywood: materialName('plywood'), painted: t('painted'), export: t('export'),
          assembly: t('assembly'), step: t('step'), ground: partName('Floor'), wall: partName('Left side'), roof: partName('Roof'),
        }} />
      </div>
      <div className="dialog-body">
        <div className="tip-slide"><h3>{SLIDES[i].title}</h3><p>{SLIDES[i].text}</p></div>
      </div>
      <div className="dialog-footer">
        <div className="dots" aria-hidden="true">{SLIDES.map((_, k) => <i key={k} aria-current={k === i || undefined} />)}</div>
        <span className="spacer" aria-hidden="true" />
        <button type="button" className="btn btn-secondary" disabled={i === 0} onClick={() => setI(i - 1)}>{t('back')}</button>
        {i < SLIDES.length - 1
          ? <button type="button" className="btn btn-primary" onClick={() => setI(i + 1)}>{t('next')}</button>
          : <button type="button" className="btn btn-primary" onClick={onClose}>{t('done')}</button>}
      </div>
    </dialog>
  );
}

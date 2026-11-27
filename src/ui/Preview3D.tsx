import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Viewer, type PaintColors } from '../view3d/viewer';
import type { Finish } from '../materials';
import type { PartIR } from '../types';
import type { ZoomHandle } from './Sheets2D';
import { StepTags } from '../view3d/tags';
import { t, partName } from '../i18n';

interface Preview3DProps {
  result: { parts: PartIR[] } | null;
  modelKey: string;
  step: number;
  finish: Finish;
  paint: PaintColors;
  roll?: boolean;
  onZoom?: (zoom: number) => void;
}

declare global { interface Window { __viewer?: Viewer } }

export const Preview3D = forwardRef<ZoomHandle, Preview3DProps>(function Preview3D({ result, modelKey, step, finish, paint, roll = false, onZoom }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const tags = useRef<StepTags | null>(null);
  const lastKey = useRef<string | null>(null);
  const zoomCb = useRef(onZoom);
  zoomCb.current = onZoom;

  useEffect(() => {
    viewer.current = new Viewer(host.current!, { onZoom: (z) => zoomCb.current?.(z) });
    tags.current = new StepTags(viewer.current, { title: (name) => partName(name) });
    if (import.meta.env.DEV) window.__viewer = viewer.current;
    return () => { tags.current!.dispose(); tags.current = null; viewer.current!.dispose(); viewer.current = null; };
  }, []);

  useEffect(() => {
    if (!result || !viewer.current) return;
    const refit = lastKey.current !== modelKey;
    lastKey.current = modelKey;
    viewer.current.setModel(result.parts, { refit });
    tags.current?.update();
  }, [result, modelKey]);

  useEffect(() => { viewer.current?.setStep(step); tags.current?.update(); }, [step]);
  useEffect(() => { if (finish) viewer.current?.setFinish(finish); }, [finish]);
  useEffect(() => { viewer.current?.setPaint(paint || null); }, [paint]);
  useEffect(() => { viewer.current?.setRoll(roll); }, [roll]);

  useImperativeHandle(ref, () => ({
    zoomBy: (f: number) => viewer.current?.zoomBy(f),
    zoomTo: (z: number) => viewer.current?.zoomTo(z),
    fit: () => viewer.current?.fit(),
  }));

  return <div className="stage-3d" ref={host} aria-label={t('preview3d')} role="img" />;
});

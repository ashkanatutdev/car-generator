// The car cards: a painted side view of each car, drawn from its own parts (tools/thumbs.ts), on
// a sky and a road. 112 x 112 grid.
import type { ReactElement } from 'react';
import { THUMB_PATHS } from './thumbs-data';
import { CARS } from './index';

const GROUND = 96;

function Scene({ id }: { id: string }) {
  const paths = THUMB_PATHS[id] || [];
  return (
    <svg className="thumb-scene" viewBox="0 0 112 112" aria-hidden="true">
      <defs>
        <linearGradient id={`sky-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d6e4ee" />
          <stop offset="1" stopColor="#f3efe6" />
        </linearGradient>
      </defs>
      <rect width="112" height="112" fill={`url(#sky-${id})`} />
      <rect y={GROUND} width="112" height={112 - GROUND} fill="#8c8a84" />
      <path d={`M0 ${GROUND + 7}H112`} stroke="#f3efe6" strokeWidth="1" strokeDasharray="6 5" />
      {paths.map(([d, fill], i) => <path key={i} d={d} fill={fill} fillRule="evenodd" stroke="#00000030" strokeWidth="0.25" />)}
    </svg>
  );
}

export const THUMBS: Record<string, ReactElement> = Object.fromEntries(CARS.map((c) => [c.id, <Scene key={c.id} id={c.id} />]));

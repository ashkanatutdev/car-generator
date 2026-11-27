// Openings must stay apart: in every part, two cut-outs that run into each other (or leave a
// bridge thinner than 2 x GAP mm between them) are reported. 3 mm, several sizes, built without joints.
// usage: node tools/holes.mjs [car-id] [size...]
import { CARS } from '../src/cars/index';
import { optionDefaults } from '../src/generate';
import { solid, offsetShapes, diffShapes, shapesArea, bbox } from '../src/geom/poly';
import type { CarModel } from '../src/types';

const T = 3, GAP = 0.4;
const [cid, ...sizes] = process.argv.slice(2);
const sheet = { w: 300, h: 300 };

function check(m: CarModel, size: number) {
  const kit = m.build({ t: T, kerf: 0, size, opt: optionDefaults(m), joints: false });
  const errs: string[] = [];
  for (const p of kit.parts) {
    const body = solid(p.adds);
    // only openings well inside the part: notches on the edge are allowed to meet
    const inner = p.subs.filter((s) => shapesArea(diffShapes(offsetShapes(solid([s]), GAP), body)) < 0.01);
    if (inner.length < 2) continue;
    const merged = solid(inner).length, near = offsetShapes(solid(inner), GAP).length;
    if (merged < inner.length || near < merged) {
      const b = bbox(inner);
      errs.push(`${p.code} (${p.name}): ${inner.length - merged} merged, ${merged - near} too close` + ` [${b.x0.toFixed(0)}..${b.x1.toFixed(0)} x ${b.y0.toFixed(0)}..${b.y1.toFixed(0)}]`);
    }
  }
  return errs;
}

let bad = 0;
for (const m of CARS.filter((x) => !cid || x.id === cid)) {
  const lo = m.minSize(T), hi = Math.max(lo, m.maxSize(sheet, 5));
  const list = sizes.length ? sizes.map(Number) : [lo, Math.min(hi, Math.max(lo, m.defaultSize)), Math.round((lo + hi) / 2), hi];
  for (const size of list) for (const e of check(m, size)) { bad++; console.log(`${m.id} ${size} mm: ${e}`); }
  console.log(`${m.id}: sizes ${list.join(', ')} checked`);
}
console.log(bad ? `${bad} parts with openings that meet` : 'every opening stands apart');

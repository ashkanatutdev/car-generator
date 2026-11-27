// No cut may ever touch a joint: built without joints and with them, every window, arch and opening
// of every part must still be there (same area), and every part must stay one piece. 3 mm, several sizes.
// usage: node tools/cuts.mjs [car-id] [size...]
import { CARS } from '../src/cars/index';
import { optionDefaults } from '../src/generate';
import { area } from '../src/geom/poly';
import type { CarModel } from '../src/types';

const T = 3;
const [cid, ...sizes] = process.argv.slice(2);
const sheet = { w: 300, h: 300 };

function intact(m: CarModel, size: number) {
  const opt = optionDefaults(m);
  const des = m.build({ t: T, kerf: 0, size, opt, joints: false }).build().parts;
  const full = m.build({ t: T, kerf: 0, size, opt }).build();
  const errs = [...full.warnings];
  des.forEach((d, i) => {
    const f = full.parts[i];
    if (!f || f.code !== d.code) { errs.push(`part order differs at ${d.code}`); return; }
    const have = f.shapes.flatMap((s) => s.holes).map((h) => Math.abs(area(h)));
    const lost = d.shapes.flatMap((s) => s.holes).filter((h) => !have.some((a) => Math.abs(a - Math.abs(area(h))) < 0.01)).length;
    if (lost) errs.push(`${d.code}: ${lost} cut(s) touched by a joint`);
  });
  return errs;
}

let bad = 0;
for (const m of CARS.filter((x) => !cid || x.id === cid)) {
  const lo = m.minSize(T), hi = Math.max(lo, m.maxSize(sheet, 5));
  const list = sizes.length ? sizes.map(Number) : [lo, Math.min(hi, Math.max(lo, m.defaultSize)), Math.round((lo + hi) / 2), hi];
  for (const size of list) for (const e of intact(m, size)) { bad++; console.log(`${m.id} ${size} mm: ${e}`); }
  console.log(`${m.id}: sizes ${list.join(', ')} checked`);
}
console.log(bad ? `${bad} problems` : 'every cut is intact');

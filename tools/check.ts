// Build every car (3 mm) at several lengths: warnings, sheets, part collisions, SVG output.
// usage: npx tsx tools/check.ts [car-id] [length] [--svg]
import fs from 'node:fs';
import path from 'node:path';
import { CARS } from '../src/cars/index';
import { generate } from '../src/generate';
import { collisions } from './collide';
import { sheetSVG } from '../src/geom/svg';

const args = process.argv.slice(2);
const wantSvg = args.includes('--svg');
const [cid, sArg] = args.filter((a) => !a.startsWith('--'));
const outDir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), 'out');

const list = cid ? CARS.filter((m) => m.id === cid) : CARS;
const sheet = { w: 300, h: 300 };
let bad = 0;
for (const m of list) {
  const t = 3;
  const lo = m.minSize(t), hi = Math.max(lo, m.maxSize(sheet, 5));
  const sizes = sArg ? [Number(sArg)] : [lo, Math.min(hi, Math.max(lo, m.defaultSize)), Math.round((lo + hi) / 2), hi];
  for (const size of [...new Set(sizes)]) {
    const t0 = Date.now();
    const res = generate(m, { t, kerf: 0.1, size, sheet, opt: {}, labels: true });
    const ms = Date.now() - t0;
    const col = collisions(res.parts);
    if (res.failed.length || res.warnings.length || col.length) bad++;
    console.log(`${m.id} length=${size} (max ${hi}): ${res.parts.length} parts, ${res.sheets.length} sheets, ${ms} ms` +
      (res.failed.length ? `, FAILED ${res.failed.length}` : '') + (res.warnings.length ? `\n  warn: ${res.warnings.join('; ')}` : ''));
    for (const c of col.slice(0, 12)) console.log(`  overlap ${c.a.code}(${c.a.name}) x ${c.b.code}(${c.b.name}): ${c.n} pts ~${c.vol.toFixed(1)} mm3`);
    if (wantSvg) {
      fs.mkdirSync(outDir, { recursive: true });
      const byId = new Map(res.parts.map((p) => [p.id, p]));
      res.sheets.forEach((s, i) => fs.writeFileSync(path.join(outDir, `${m.id}_${size}_s${i + 1}.svg`), sheetSVG(s, byId, { labels: true })));
    }
  }
}
console.log(bad ? `${bad} builds with problems` : 'all clean');

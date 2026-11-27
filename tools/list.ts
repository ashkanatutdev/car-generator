import { CARS } from '../src/cars/index';
import { generate } from '../src/generate';
const [id, size] = process.argv.slice(2);
const m = CARS.find((x) => x.id === id)!;
const r = generate(m, { t: 3, kerf: 0.1, size: +size, sheet: { w: 300, h: 300 } });
const c: Record<string, string> = {};
for (const p of r.parts) c[p.code] = `${p.name} x${(+(c[p.code]?.split(' x').pop() || 0)) + 1}`;
console.log(Object.entries(c).map(([k, v]) => `${k} ${v}`).join('\n'));
console.log(r.warnings, r.parts.length, 'parts');

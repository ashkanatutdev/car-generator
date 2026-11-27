import { CARS } from '../src/cars/index';
import { generate } from '../src/generate';
const [id, t, size] = process.argv.slice(2);
const m = CARS.find((x) => x.id === id)!;
const r = generate(m, { t: +t, kerf: 0.1, size: +size, sheet: { w: 300, h: 300 } });
const c: Record<string, number> = {};
for (const p of r.parts) c[p.code] = (c[p.code] || 0) + 1;
console.log(Object.entries(c).map(([k, v]) => `${k}x${v}`).join(' '));
console.log(r.warnings);

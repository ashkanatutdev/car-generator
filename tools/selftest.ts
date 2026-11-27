import { Kit } from '../src/geom/kit';
import { frame, Z } from '../src/geom/vec';
import { rect } from '../src/geom/poly';
import { collisions } from './collide';
const k = new Kit({ t: 3 });
k.part({ code: 'A', frame: frame([0, 0, 0], [1, 0, 0], [0, 1, 0]), outline: rect(0, 0, 50, 50) });
k.part({ code: 'B', frame: frame([10, 10, -5], [1, 0, 0], Z), outline: rect(0, 0, 20, 20) });
console.log(collisions(k.build().parts).map((c) => c.a.code + c.b.code + ' ' + c.n));

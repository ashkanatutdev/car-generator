// Procedural material textures, shared by the 3D preview and the finish swatches.
import type { Finish } from '../materials';

const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// Surface of the sheet: wood grain, fine MDF fibre, or nothing for acrylic
export function faceCanvas(f: Finish, N = 512) {
  if (f.kind === 'acrylic') return null;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  const [r0, g0, b0] = hex(f.face);
  const rnd = rng(f.kind === 'wood' ? 7 : 11);
  if (f.kind === 'wood') {
    const rows = new Float32Array(N);
    for (let y = 0; y < N; y++) rows[y] = Math.sin(y * 0.11) * 0.35 + Math.sin(y * 0.037 + 1.3) * 0.5 + (rnd() - 0.5) * 0.6;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const wob = Math.sin(x * 0.013 + y * 0.02) * 3 + Math.sin(x * 0.041) * 1.2;
      const v = rows[(y + Math.round(wob) + N) % N] * 0.5 + (rnd() - 0.5) * 0.25;
      const k = 1 + v * 0.08, i = (y * N + x) * 4;
      img.data[i] = Math.min(255, r0 * k); img.data[i + 1] = Math.min(255, g0 * k); img.data[i + 2] = Math.min(255, b0 * k); img.data[i + 3] = 255;
    }
  } else {
    for (let i = 0; i < N * N; i++) {
      const k = 1 + (rnd() - 0.5) * 0.06;
      img.data[i * 4] = Math.min(255, r0 * k); img.data[i * 4 + 1] = Math.min(255, g0 * k); img.data[i * 4 + 2] = Math.min(255, b0 * k); img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Laser-cut edge of plywood: three plies with darker glue lines (one repeat = one sheet thickness)
export function plyCanvas(f: Finish) {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 96;
  const g = c.getContext('2d')!;
  const [r, gg, b] = hex(f.edge!);
  for (let y = 0; y < 96; y++) {
    const ply = Math.floor(y / 32), inPly = y % 32;
    const k = (ply % 2 ? 0.92 : 1.04) * (inPly < 2 || inPly > 29 ? 0.7 : 1);
    g.fillStyle = `rgb(${Math.min(255, r * k)},${Math.min(255, gg * k)},${Math.min(255, b * k)})`;
    g.fillRect(0, y, 8, 1);
  }
  return c;
}

const cache = new Map<string, string>();
export function swatchURL(f: Finish) {
  if (cache.has(f.id)) return cache.get(f.id)!;
  const N = 114, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const src = faceCanvas(f, 256);
  if (src) g.drawImage(src, 0, 0, 256, 256, 0, 0, N, N);
  else {
    if (f.transmission) {
      // a faint checker shows through transparent sheets
      for (let y = 0; y < N; y += 19) for (let x = 0; x < N; x += 19) {
        g.fillStyle = (x + y) / 19 % 2 ? '#d9dcdf' : '#f2f3f4';
        g.fillRect(x, y, 19, 19);
      }
      g.globalAlpha = 1 - f.transmission * 0.75;
    }
    g.fillStyle = f.face;
    g.fillRect(0, 0, N, N);
    g.globalAlpha = 1;
    const sheen = g.createLinearGradient(0, 0, N, N);
    sheen.addColorStop(0, f.metal ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.35)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, N, N);
  }
  const url = c.toDataURL('image/png');
  cache.set(f.id, url);
  return url;
}

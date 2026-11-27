/*
 * Sheet materials: plywood and MDF only, the curved panels bend on their flex cuts (acrylic would crack).
 * `kerf` is a typical starting value for a diode/CO2 desktop laser; the fit test
 * fine-tunes it. Finish values only drive the 3D preview and the swatches, never the cut files.
 *   kind  wood | mdf | acrylic
 *   face  surface colour, edge  colour of the laser-cut edge, line  colour of engraved lines
 */
export interface Finish {
  id: string;
  label: string;
  kind: 'wood' | 'mdf' | 'acrylic';
  face: string;
  edge?: string;
  line: string;
  plies?: boolean;
  transmission?: number;
  roughness?: number;
  metal?: boolean;
}
export interface Material { id: string; label: string; kerf: number; finishes: Finish[] }

export const MATERIALS: Material[] = [
  {
    id: 'plywood', label: 'Plywood', kerf: 0.1,
    finishes: [
      { id: 'basswood', label: 'Basswood', kind: 'wood', face: '#ead3a8', edge: '#9a6b3f', line: '#6b4524', plies: true },
      { id: 'birch', label: 'Birch', kind: 'wood', face: '#efdcbb', edge: '#a0744a', line: '#6e4a2a', plies: true },
      { id: 'poplar', label: 'Poplar', kind: 'wood', face: '#e2cc9c', edge: '#94673c', line: '#654222', plies: true },
      { id: 'bamboo', label: 'Bamboo', kind: 'wood', face: '#d8b47a', edge: '#8a5d33', line: '#5e3d1e', plies: true },
      { id: 'cherry', label: 'Cherry', kind: 'wood', face: '#b67852', edge: '#6e4128', line: '#4a2a17', plies: true },
      { id: 'walnut', label: 'Walnut', kind: 'wood', face: '#80583b', edge: '#4c3120', line: '#2f1d12', plies: true },
    ],
  },
  {
    id: 'mdf', label: 'MDF', kerf: 0.12,
    finishes: [
      { id: 'natural', label: 'Natural', kind: 'mdf', face: '#b08a5e', edge: '#6f5032', line: '#4b331e' },
      { id: 'white', label: 'White', kind: 'mdf', face: '#efede7', edge: '#9c8a6d', line: '#8a8378' },
      { id: 'grey', label: 'Grey', kind: 'mdf', face: '#8d8f91', edge: '#5b5650', line: '#4a4b4d' },
      { id: 'black', label: 'Black', kind: 'mdf', face: '#2c2b29', edge: '#1d1c1b', line: '#6a6762' },
    ],
  },
];

export const materialById = (id: string) => MATERIALS.find((m) => m.id === id) || MATERIALS[0];
export const finishById = (mat: Material, id: string) => mat.finishes.find((f) => f.id === id) || mat.finishes[0];

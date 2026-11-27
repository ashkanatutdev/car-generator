/*
 * Sheet materials. `kerf` is a typical starting value for a diode/CO2 desktop laser; the fit test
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
  {
    id: 'acrylic', label: 'Acrylic', kerf: 0.08,
    finishes: [
      { id: 'clear', label: 'Clear', kind: 'acrylic', face: '#ffffff', transmission: 0.96, roughness: 0.04, line: '#f4f6f8' },
      { id: 'frosted', label: 'Frosted', kind: 'acrylic', face: '#f5f7f8', transmission: 0.75, roughness: 0.5, line: '#ffffff' },
      { id: 'white', label: 'White', kind: 'acrylic', face: '#f3f3f1', roughness: 0.12, line: '#d6d6d4' },
      { id: 'black', label: 'Black', kind: 'acrylic', face: '#141414', roughness: 0.08, line: '#c8c8c8' },
      { id: 'red', label: 'Red', kind: 'acrylic', face: '#d4222b', transmission: 0.55, roughness: 0.06, line: '#ffd6d6' },
      { id: 'blue', label: 'Blue', kind: 'acrylic', face: '#1f5fbf', transmission: 0.55, roughness: 0.06, line: '#d8e6ff' },
      { id: 'green', label: 'Green', kind: 'acrylic', face: '#1f9a55', transmission: 0.55, roughness: 0.06, line: '#d6f5e2' },
      { id: 'yellow', label: 'Yellow', kind: 'acrylic', face: '#f2c230', transmission: 0.5, roughness: 0.06, line: '#fff4cf' },
      { id: 'gold', label: 'Gold mirror', kind: 'acrylic', face: '#d9b04c', metal: true, roughness: 0.12, line: '#fff2c4' },
      { id: 'silver', label: 'Silver mirror', kind: 'acrylic', face: '#d8dbde', metal: true, roughness: 0.08, line: '#ffffff' },
    ],
  },
];

export const materialById = (id: string) => MATERIALS.find((m) => m.id === id) || MATERIALS[0];
export const finishById = (mat: Material, id: string) => mat.finishes.find((f) => f.id === id) || mat.finishes[0];

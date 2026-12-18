import { BGModel, SchematicDomain } from './types';

export interface PresetEntry {
  id: string;
  name: string;
  description: string;
  defaultDomain: SchematicDomain;
  model: BGModel;
}

export const PRESETS: PresetEntry[] = [
  {
    id: 'msd',
    name: 'Masse–Ressort–Amortisseur',
    description: 'Oscillateur classique',
    defaultDomain: 'mechanical',
    model: {
      name: 'Masse–Ressort–Amortisseur',
      defaultDomain: 'mechanical',
      nodes: [
        { id: 'se1', type: 'Se', domain: 'mechanical', label: 'F', x: -220, y: 0, value: 1, unit: 'N' },
        { id: 'j1', type: '1', label: '1', x: 0, y: 0, value: 0 },
        { id: 'i1', type: 'I', domain: 'mechanical', label: 'm', x: 0, y: -150, value: 1, unit: 'kg' },
        { id: 'r1', type: 'R', domain: 'mechanical', label: 'b', x: 220, y: 0, value: 0.6, unit: 'N·s/m' },
        { id: 'c1', type: 'C', domain: 'mechanical', label: '1/k', x: 0, y: 150, value: 0.5, unit: 'm/N' },
      ],
      bonds: [
        { id: 'b1', index: 1, from: 'se1', to: 'j1' },
        { id: 'b2', index: 2, from: 'j1', to: 'i1' },
        { id: 'b3', index: 3, from: 'j1', to: 'r1' },
        { id: 'b4', index: 4, from: 'j1', to: 'c1' },
      ],
    },
  },
  {
    id: 'rlc',
    name: 'Circuit RLC série',
    description: 'Boucle résonante',
    defaultDomain: 'electrical',
    model: {
      name: 'Circuit RLC série',
      defaultDomain: 'electrical',
      nodes: [
        { id: 'se1', type: 'Se', domain: 'electrical', label: 'V', x: -220, y: 0, value: 5, unit: 'V' },
        { id: 'j1', type: '1', label: '1', x: 0, y: 0, value: 0 },
        { id: 'r1', type: 'R', domain: 'electrical', label: 'R', x: 0, y: -150, value: 1.2, unit: 'Ω' },
        { id: 'i1', type: 'I', domain: 'electrical', label: 'L', x: 220, y: 0, value: 0.8, unit: 'H' },
        { id: 'c1', type: 'C', domain: 'electrical', label: 'C', x: 0, y: 150, value: 0.4, unit: 'F' },
      ],
      bonds: [
        { id: 'b1', index: 1, from: 'se1', to: 'j1' },
        { id: 'b2', index: 2, from: 'j1', to: 'r1' },
        { id: 'b3', index: 3, from: 'j1', to: 'i1' },
        { id: 'b4', index: 4, from: 'j1', to: 'c1' },
      ],
    },
  },
  {
    id: 'dc-motor',
    name: 'Moteur à courant continu (MCC)',
    description: 'Couplage par gyrateur',
    defaultDomain: 'mixed',
    model: {
      name: 'Moteur à courant continu (MCC)',
      defaultDomain: 'mixed',
      nodes: [
        { id: 'se1', type: 'Se', domain: 'electrical', label: 'U', x: -340, y: 0, value: 12, unit: 'V' },
        { id: 'j1e', type: '1', label: '1', x: -160, y: 0, value: 0 },
        { id: 'ra', type: 'R', domain: 'electrical', label: 'R', x: -160, y: -140, value: 1.5, unit: 'Ω' },
        { id: 'la', type: 'I', domain: 'electrical', label: 'L', x: -160, y: 140, value: 0.5, unit: 'H' },
        { id: 'gy1', type: 'GY', label: 'K', x: 0, y: 0, value: 1.0, unit: 'N·m/A' },
        { id: 'j1m', type: '1', label: '1', x: 160, y: 0, value: 0 },
        { id: 'jm', type: 'I', domain: 'mechanical', label: 'J', x: 160, y: -140, value: 0.8, unit: 'kg·m²' },
        { id: 'bm', type: 'R', domain: 'mechanical', label: 'b', x: 340, y: 0, value: 0.4, unit: 'N·m·s' },
      ],
      bonds: [
        { id: 'b1', index: 1, from: 'se1', to: 'j1e' },
        { id: 'b2', index: 2, from: 'j1e', to: 'ra' },
        { id: 'b3', index: 3, from: 'j1e', to: 'la' },
        { id: 'b4', index: 4, from: 'j1e', to: 'gy1' },
        { id: 'b5', index: 5, from: 'gy1', to: 'j1m' },
        { id: 'b6', index: 6, from: 'j1m', to: 'jm' },
        { id: 'b7', index: 7, from: 'j1m', to: 'bm' },
      ],
    },
  },
];

export function cloneModel(model: BGModel): BGModel {
  return {
    name: model.name,
    defaultDomain: model.defaultDomain,
    nodes: model.nodes.map((n) => ({ ...n })),
    bonds: model.bonds.map((b) => ({ ...b })),
  };
}

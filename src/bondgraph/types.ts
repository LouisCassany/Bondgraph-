export type ElementType = 'Se' | 'Sf' | 'C' | 'I' | 'R' | '0' | '1' | 'TF' | 'GY';

export type SchematicDomain = 'mechanical' | 'electrical' | 'mixed';

export type ViewMode = 'bondgraph' | 'schematic';

export type ElementDomain = 'mechanical' | 'electrical';

export interface BGNode {
  id: string;
  type: ElementType;
  /** Physical nature of this element (e.g., mechanical damper vs electrical resistor). */
  domain?: ElementDomain;
  /** Expression displayed after ":" in bond graph notation, e.g., "F", "1/k", "m", "b". */
  label: string;
  x: number;
  y: number;
  value: number;
  unit?: string;
}

export interface ElementNatureOption {
  domain: ElementDomain;
  label: string;
  defaultSymbol: string;
  defaultUnit: string;
}

export const ELEMENT_NATURE_OPTIONS: Partial<Record<ElementType, [ElementNatureOption, ElementNatureOption]>> = {
  R: [
    { domain: 'mechanical', label: 'Amortisseur', defaultSymbol: 'b', defaultUnit: 'N·s/m' },
    { domain: 'electrical', label: 'Résistance', defaultSymbol: 'R', defaultUnit: 'Ω' },
  ],
  C: [
    { domain: 'mechanical', label: 'Ressort', defaultSymbol: '1/k', defaultUnit: 'm/N' },
    { domain: 'electrical', label: 'Condensateur', defaultSymbol: 'C', defaultUnit: 'F' },
  ],
  I: [
    { domain: 'mechanical', label: 'Masse / Inertie', defaultSymbol: 'm', defaultUnit: 'kg' },
    { domain: 'electrical', label: 'Bobine', defaultSymbol: 'L', defaultUnit: 'H' },
  ],
  Se: [
    { domain: 'mechanical', label: 'Force / Couple', defaultSymbol: 'F', defaultUnit: 'N' },
    { domain: 'electrical', label: 'Tension', defaultSymbol: 'U', defaultUnit: 'V' },
  ],
  Sf: [
    { domain: 'mechanical', label: 'Vitesse', defaultSymbol: 'v', defaultUnit: 'm/s' },
    { domain: 'electrical', label: 'Courant', defaultSymbol: 'I', defaultUnit: 'A' },
  ],
};

export interface BGBond {
  id: string;
  index: number;
  from: string;
  to: string;
  manualCausal?: 'from' | 'to';
}

export interface BGModel {
  name: string;
  defaultDomain?: SchematicDomain;
  nodes: BGNode[];
  bonds: BGBond[];
}

export type CausalEnd = 'from' | 'to';

export type StorageCausality = 'integral' | 'derivative' | 'unassigned';

export type CausalityStatus = 'empty' | 'valid' | 'derivative' | 'conflict' | 'incomplete';

export interface CausalityIssue {
  kind: 'conflict' | 'derivative' | 'incomplete';
  message: string;
  bondIds: string[];
  nodeIds: string[];
}

export interface CausalityResult {
  status: CausalityStatus;
  assigned: Record<string, CausalEnd>;
  storage: Record<string, StorageCausality>;
  conflictBondIds: string[];
  conflictNodeIds: string[];
  issues: CausalityIssue[];
  complete: boolean;
}

export interface ElementMeta {
  type: ElementType;
  name: string;
  shortName: string;
  shortDesc: string;
  category: 'source' | 'passive' | 'junction' | 'transducer';
  defaultLabel: string;
  defaultValue: number;
  defaultUnit: string;
  paramName: string;
  isTwoPort?: boolean;
  isJunction?: boolean;
  isStorage?: boolean;
}

export const ELEMENT_META: Record<ElementType, ElementMeta> = {
  Se: {
    type: 'Se',
    name: "Source d'effort",
    shortName: 'Effort',
    shortDesc: 'Impose un effort (force, tension, couple)',
    category: 'source',
    defaultLabel: 'f',
    defaultValue: 1,
    defaultUnit: 'N',
    paramName: 'Amplitude',
  },
  Sf: {
    type: 'Sf',
    name: 'Source de flux',
    shortName: 'Flux',
    shortDesc: 'Impose un flux (vitesse, courant)',
    category: 'source',
    defaultLabel: 'v',
    defaultValue: 1,
    defaultUnit: 'm/s',
    paramName: 'Amplitude',
  },
  C: {
    type: 'C',
    name: 'Capacité',
    shortName: 'Cap.',
    shortDesc: 'Stocke l’énergie potentielle (e = q / C)',
    category: 'passive',
    defaultLabel: '1/k',
    defaultValue: 0.5,
    defaultUnit: 'm/N',
    paramName: 'Souplesse C',
    isStorage: true,
  },
  I: {
    type: 'I',
    name: 'Inertie',
    shortName: 'Inert.',
    shortDesc: 'Stocke l’énergie cinétique (f = p / I)',
    category: 'passive',
    defaultLabel: 'm',
    defaultValue: 1,
    defaultUnit: 'kg',
    paramName: 'Inertie I',
    isStorage: true,
  },
  R: {
    type: 'R',
    name: 'Résistance',
    shortName: 'Résist.',
    shortDesc: 'Dissipe de la puissance (e = R · f)',
    category: 'passive',
    defaultLabel: 'b',
    defaultValue: 0.6,
    defaultUnit: 'N·s/m',
    paramName: 'Coefficient R',
  },
  '0': {
    type: '0',
    name: 'Jonction 0',
    shortName: 'Jonc.',
    shortDesc: 'Effort commun, somme des flux nulle',
    category: 'junction',
    defaultLabel: '0',
    defaultValue: 0,
    defaultUnit: '',
    paramName: '',
    isJunction: true,
  },
  '1': {
    type: '1',
    name: 'Jonction 1',
    shortName: 'Jonc.',
    shortDesc: 'Flux commun, somme des efforts nulle',
    category: 'junction',
    defaultLabel: '1',
    defaultValue: 0,
    defaultUnit: '',
    paramName: '',
    isJunction: true,
  },
  TF: {
    type: 'TF',
    name: 'Transformateur',
    shortName: 'Trans.',
    shortDesc: 'e₁ = n·e₂, f₂ = n·f₁',
    category: 'transducer',
    defaultLabel: 'n',
    defaultValue: 2,
    defaultUnit: '',
    paramName: 'Rapport n',
    isTwoPort: true,
  },
  GY: {
    type: 'GY',
    name: 'Gyrateur',
    shortName: 'Gyrat.',
    shortDesc: 'e₁ = r·f₂, e₂ = r·f₁',
    category: 'transducer',
    defaultLabel: 'K',
    defaultValue: 1,
    defaultUnit: '',
    paramName: 'Constante K',
    isTwoPort: true,
  },
};

export const ELEMENT_ORDER: ElementType[] = ['Se', 'Sf', 'C', 'I', 'R', '0', '1', 'TF', 'GY'];

export type ToolMode = 'select' | 'bond' | 'pan' | ElementType;

import { buildAdjacency, otherNodeId } from './causality';
import { BGModel, BGNode, ElementDomain, ElementType, SchematicDomain } from './types';

export interface SchematicStage {
  junction: BGNode;
  sources: BGNode[];
  inertias: BGNode[];
  capacitors: BGNode[];
  resistors: BGNode[];
  /** Connected 2-port edges leading to other stages */
  outgoingTwoPorts: { twoPort: BGNode; targetStageIndex: number }[];
}

export interface StageConnection {
  fromStageIndex: number;
  toStageIndex: number;
  via?: BGNode;
}

export interface SchematicAnalysis {
  kind: 'empty' | 'single-1' | 'single-0' | 'coupled-two-port' | 'general';
  stages: SchematicStage[];
  /** Direct or 2-port links between stages for multi-stage schematics */
  stageConnections: StageConnection[];
  /** Primary 2-port transducer when kind === 'coupled-two-port' */
  transducer?: BGNode;
  /** Unattached / standalone elements */
  looseNodes: BGNode[];
}

export type LegendDomainGroup = 'electrical' | 'mechanical' | 'transducer';

export interface SchematicLegendItem {
  id: string;
  elementType: ElementType;
  group: LegendDomainGroup;
  symbol: string;
  natureLabel: string;
  isLoose: boolean;
}

/**
 * Resolves an individual element's physical nature ('mechanical' | 'electrical').
 * Explicit node.domain always wins; otherwise infer from symbol/unit.
 */
export function resolveNodeDomain(node: BGNode): ElementDomain {
  if (node.domain === 'mechanical' || node.domain === 'electrical') {
    return node.domain;
  }
  const lbl = node.label.trim();
  const unit = (node.unit ?? '').trim();
  if (
    ['U', 'V', 'L', 'C', 'R', 'I'].includes(lbl) ||
    ['Ω', 'H', 'F', 'V', 'A'].includes(unit)
  ) {
    return 'electrical';
  }
  return 'mechanical';
}

/**
 * Determines the primary schematic layout for a model from its elements:
 * - 'mixed' whenever a gyrator (GY) couples parts or both domains appear across stages
 * - otherwise the majority domain of the model's 1-port elements
 */
export function resolveSchematicDomain(model: BGModel): SchematicDomain {
  const hasGyrator = model.nodes.some((n) => n.type === 'GY');
  if (hasGyrator) return 'mixed';

  let elecScore = 0;
  let mechScore = 0;
  for (const n of model.nodes) {
    if (n.type === '0' || n.type === '1' || n.type === 'TF' || n.type === 'GY') continue;
    if (resolveNodeDomain(n) === 'electrical') elecScore += 1;
    else mechScore += 1;
  }
  if (elecScore === 0 && mechScore === 0) {
    return model.defaultDomain ?? 'mechanical';
  }
  return elecScore > mechScore ? 'electrical' : 'mechanical';
}

/**
 * Picks a sensible default physical nature when adding a new 1-port element to a model.
 */
export function getDefaultNodeDomain(model: BGModel): ElementDomain {
  return resolveSchematicDomain(model) === 'electrical' ? 'electrical' : 'mechanical';
}

/**
 * Resolves the dominant domain for an individual schematic stage.
 */
export function resolveStageDomain(
  stage: SchematicStage,
  fallback: ElementDomain = 'mechanical'
): ElementDomain {
  const members = [
    ...stage.sources,
    ...stage.inertias,
    ...stage.capacitors,
    ...stage.resistors,
  ];
  if (members.length === 0) return fallback;
  let elec = 0;
  let mech = 0;
  for (const n of members) {
    if (resolveNodeDomain(n) === 'electrical') elec += 1;
    else mech += 1;
  }
  if (elec === mech) return fallback;
  return elec > mech ? 'electrical' : 'mechanical';
}

/**
 * Formats a clean parameter label for schematic display.
 * E.g. for C : 1/k in mechanical/mixed domain, spring stiffness is "k".
 * In electrical domain, C : 1/k stays "1/k" faithfully.
 */
export function schematicSymbolLabel(node: BGNode, domain: SchematicDomain): string {
  const raw = (node.label || node.type).trim();
  const nodeDom = node.domain ?? domain;
  if ((nodeDom === 'mechanical' || nodeDom === 'mixed') && node.type === 'C') {
    if (/^1\s*\/\s*(.+)$/.test(raw)) {
      return raw.replace(/^1\s*\/\s*/, '').trim();
    }
  }
  return raw;
}

/**
 * Analyzes any bond graph topology into structured physical stages
 * so both mechanical and electrical equivalent schematics reflect live edits accurately.
 */
export function analyzeForSchematic(model: BGModel): SchematicAnalysis {
  if (model.nodes.length === 0) {
    return { kind: 'empty', stages: [], stageConnections: [], looseNodes: [] };
  }

  const adj = buildAdjacency(model);
  const nodeMap = new Map(model.nodes.map((n) => [n.id, n]));
  const junctions = model.nodes.filter((n) => n.type === '0' || n.type === '1');
  const twoPorts = model.nodes.filter((n) => n.type === 'TF' || n.type === 'GY');

  if (junctions.length === 0) {
    return {
      kind: 'general',
      stages: [],
      stageConnections: [],
      looseNodes: model.nodes,
    };
  }

  const stageByJunctionId = new Map<string, number>();
  const stages: SchematicStage[] = junctions.map((j, idx) => {
    stageByJunctionId.set(j.id, idx);
    return {
      junction: j,
      sources: [],
      inertias: [],
      capacitors: [],
      resistors: [],
      outgoingTwoPorts: [],
    };
  });

  const usedNodeIds = new Set<string>(junctions.map((j) => j.id));

  // Assign direct 1-port neighbors to their junction stage
  for (let si = 0; si < junctions.length; si++) {
    const j = junctions[si];
    const stage = stages[si];
    const inc = adj.get(j.id) ?? [];
    for (const b of inc) {
      const other = nodeMap.get(otherNodeId(b, j.id));
      if (!other) continue;
      if (other.type === 'Se' || other.type === 'Sf') {
        stage.sources.push(other);
        usedNodeIds.add(other.id);
      } else if (other.type === 'I') {
        stage.inertias.push(other);
        usedNodeIds.add(other.id);
      } else if (other.type === 'C') {
        stage.capacitors.push(other);
        usedNodeIds.add(other.id);
      } else if (other.type === 'R') {
        stage.resistors.push(other);
        usedNodeIds.add(other.id);
      }
    }
  }

  const stageConnections: StageConnection[] = [];

  // Detect 2-port connections between stages
  let primaryTransducer: BGNode | undefined;
  for (const tp of twoPorts) {
    const inc = adj.get(tp.id) ?? [];
    if (inc.length !== 2) continue;
    const n1 = nodeMap.get(otherNodeId(inc[0], tp.id));
    const n2 = nodeMap.get(otherNodeId(inc[1], tp.id));
    if (!n1 || !n2) continue;
    const s1 = stageByJunctionId.get(n1.id);
    const s2 = stageByJunctionId.get(n2.id);
    if (s1 !== undefined && s2 !== undefined && s1 !== s2) {
      const first = stages[s2].sources.length > 0 && stages[s1].sources.length === 0 ? s2 : s1;
      const second = first === s1 ? s2 : s1;
      stages[first].outgoingTwoPorts.push({ twoPort: tp, targetStageIndex: second });
      stageConnections.push({ fromStageIndex: first, toStageIndex: second, via: tp });
      usedNodeIds.add(tp.id);
      if (!primaryTransducer) primaryTransducer = tp;
    }
  }

  // Detect direct junction-to-junction bonds
  for (const b of model.bonds) {
    const s1 = stageByJunctionId.get(b.from);
    const s2 = stageByJunctionId.get(b.to);
    if (s1 !== undefined && s2 !== undefined && s1 !== s2) {
      stageConnections.push({ fromStageIndex: s1, toStageIndex: s2 });
    }
  }

  const looseNodes = model.nodes.filter((n) => !usedNodeIds.has(n.id));

  // Classify canonical shapes cleanly
  if (stages.length === 1 && twoPorts.length === 0) {
    return {
      kind: stages[0].junction.type === '1' ? 'single-1' : 'single-0',
      stages,
      stageConnections,
      looseNodes,
    };
  }

  if (stages.length === 2 && primaryTransducer && stageConnections.length === 1) {
    const drivenIdx = stages[1].sources.length > 0 && stages[0].sources.length === 0 ? 1 : 0;
    const loadIdx = drivenIdx === 0 ? 1 : 0;
    const ordered: SchematicStage[] = [
      {
        ...stages[drivenIdx],
        outgoingTwoPorts: [{ twoPort: primaryTransducer, targetStageIndex: 1 }],
      },
      {
        ...stages[loadIdx],
        outgoingTwoPorts: [],
      },
    ];
    return {
      kind: 'coupled-two-port',
      stages: ordered,
      stageConnections: [{ fromStageIndex: 0, toStageIndex: 1, via: primaryTransducer }],
      transducer: primaryTransducer,
      looseNodes,
    };
  }

  return {
    kind: 'general',
    stages,
    stageConnections,
    looseNodes,
  };
}

/**
 * Extracts the exact list of mechanical, electrical, and coupling elements
 * present in the current schematic so the user always sees a faithful legend.
 */
export function extractSchematicLegend(model: BGModel): SchematicLegendItem[] {
  const analysis = analyzeForSchematic(model);
  const schematicDomain = resolveSchematicDomain(model);
  const looseSet = new Set(analysis.looseNodes.map((n) => n.id));
  const items: SchematicLegendItem[] = [];

  for (const node of model.nodes) {
    if (node.type === '0' || node.type === '1') continue;

    if (node.type === 'GY') {
      items.push({
        id: node.id,
        elementType: 'GY',
        group: 'transducer',
        symbol: schematicSymbolLabel(node, schematicDomain),
        natureLabel: schematicDomain === 'mixed' ? 'Moteur / Gyrateur' : 'Gyrateur',
        isLoose: looseSet.has(node.id),
      });
      continue;
    }

    if (node.type === 'TF') {
      items.push({
        id: node.id,
        elementType: 'TF',
        group: 'transducer',
        symbol: schematicSymbolLabel(node, schematicDomain),
        natureLabel:
          schematicDomain === 'electrical'
            ? 'Transformateur'
            : schematicDomain === 'mechanical'
            ? 'Réducteur'
            : 'Transformateur',
        isLoose: looseSet.has(node.id),
      });
      continue;
    }

    const dom = resolveNodeDomain(node);
    const symbol = schematicSymbolLabel(node, dom);
    let natureLabel = '';
    if (node.type === 'Se') {
      natureLabel = dom === 'electrical' ? 'Source de tension' : 'Force / Couple';
    } else if (node.type === 'Sf') {
      natureLabel = dom === 'electrical' ? 'Source de courant' : 'Vitesse';
    } else if (node.type === 'C') {
      natureLabel = dom === 'electrical' ? 'Condensateur' : 'Ressort';
    } else if (node.type === 'I') {
      natureLabel = dom === 'electrical' ? 'Bobine' : 'Masse / Inertie';
    } else if (node.type === 'R') {
      natureLabel = dom === 'electrical' ? 'Résistance' : 'Amortisseur';
    }

    items.push({
      id: node.id,
      elementType: node.type,
      group: dom,
      symbol,
      natureLabel,
      isLoose: looseSet.has(node.id),
    });
  }

  return items;
}

/**
 * Formats inline bond graph element text according to "Se : f" or "C : 1/k".
 */
export function formatElementNotation(node: BGNode): string {
  if (node.type === '0' || node.type === '1') return node.type;
  const label = node.label.trim();
  if (!label) return node.type;
  return `${node.type} : ${label}`;
}

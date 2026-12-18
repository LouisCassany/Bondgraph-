import { buildAdjacency, otherNodeId } from './causality';
import { BGModel, BGNode, ElementDomain, SchematicDomain } from './types';

export interface SchematicStage {
  junction: BGNode;
  sources: BGNode[];
  inertias: BGNode[];
  capacitors: BGNode[];
  resistors: BGNode[];
  /** Connected 2-port edges leading to other stages */
  outgoingTwoPorts: { twoPort: BGNode; targetStageIndex: number }[];
}

export interface SchematicAnalysis {
  kind: 'empty' | 'single-1' | 'single-0' | 'coupled-two-port' | 'general';
  stages: SchematicStage[];
  /** Primary 2-port transducer when kind === 'coupled-two-port' */
  transducer?: BGNode;
  /** Unattached / standalone elements */
  looseNodes: BGNode[];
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
    return { kind: 'empty', stages: [], looseNodes: [] };
  }

  const adj = buildAdjacency(model);
  const nodeMap = new Map(model.nodes.map((n) => [n.id, n]));
  const junctions = model.nodes.filter((n) => n.type === '0' || n.type === '1');
  const twoPorts = model.nodes.filter((n) => n.type === 'TF' || n.type === 'GY');

  if (junctions.length === 0) {
    return {
      kind: 'general',
      stages: [],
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
      // Order stage with source first
      const first = stages[s2].sources.length > 0 && stages[s1].sources.length === 0 ? s2 : s1;
      const second = first === s1 ? s2 : s1;
      stages[first].outgoingTwoPorts.push({ twoPort: tp, targetStageIndex: second });
      usedNodeIds.add(tp.id);
      if (!primaryTransducer) primaryTransducer = tp;
    }
  }

  const looseNodes = model.nodes.filter((n) => !usedNodeIds.has(n.id));

  // Classify canonical shapes cleanly
  if (stages.length === 1 && twoPorts.length === 0) {
    return {
      kind: stages[0].junction.type === '1' ? 'single-1' : 'single-0',
      stages,
      looseNodes,
    };
  }

  if (stages.length === 2 && primaryTransducer) {
    // Reorder so stage[0] is the driven/source side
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
      transducer: primaryTransducer,
      looseNodes,
    };
  }

  return {
    kind: 'general',
    stages,
    looseNodes,
  };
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

import { BGBond, BGModel, BGNode, CausalEnd, CausalityIssue, CausalityResult, StorageCausality } from './types';

/**
 * Helper: given a bond and a node at one of its ends, returns whether the causal stroke
 * sits AT that node ('at') or AWAY from that node ('away').
 */
export function strokeRelativeToNode(
  bond: BGBond,
  nodeId: string,
  causalAt: CausalEnd
): 'at' | 'away' {
  const nodeEnd: CausalEnd = bond.from === nodeId ? 'from' : 'to';
  return causalAt === nodeEnd ? 'at' : 'away';
}

/**
 * Helper: convert ('at' | 'away') relative to a node into bond's absolute CausalEnd.
 */
export function endRelativeToNode(
  bond: BGBond,
  nodeId: string,
  position: 'at' | 'away'
): CausalEnd {
  const nodeEnd: CausalEnd = bond.from === nodeId ? 'from' : 'to';
  if (position === 'at') return nodeEnd;
  return nodeEnd === 'from' ? 'to' : 'from';
}

/**
 * Returns the other endpoint node id of a bond.
 */
export function otherNodeId(bond: BGBond, nodeId: string): string {
  return bond.from === nodeId ? bond.to : bond.from;
}

/**
 * Build adjacency map: nodeId -> incident bonds sorted by bond index.
 */
export function buildAdjacency(model: BGModel): Map<string, BGBond[]> {
  const adj = new Map<string, BGBond[]>();
  for (const n of model.nodes) {
    adj.set(n.id, []);
  }
  const sortedBonds = [...model.bonds].sort((a, b) => a.index - b.index);
  for (const b of sortedBonds) {
    if (adj.has(b.from) && adj.has(b.to) && b.from !== b.to) {
      adj.get(b.from)!.push(b);
      adj.get(b.to)!.push(b);
    }
  }
  return adj;
}

const SOURCE_TYPES = new Set<BGNode['type']>(['Se', 'Sf']);
const PASSIVE_TYPES = new Set<BGNode['type']>(['C', 'I', 'R']);
const TWO_PORT_TYPES = new Set<BGNode['type']>(['TF', 'GY']);

function computeSourceDistances(model: BGModel): Map<string, number> {
  const dist = new Map<string, number>();
  const queue: string[] = [];
  for (const n of model.nodes) {
    if (SOURCE_TYPES.has(n.type)) {
      dist.set(n.id, 0);
      queue.push(n.id);
    }
  }
  const adj = buildAdjacency(model);
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curDist = dist.get(cur) ?? 0;
    for (const b of adj.get(cur) ?? []) {
      const next = otherNodeId(b, cur);
      if (!dist.has(next)) {
        dist.set(next, curDist + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

/**
 * Chooses a default bond orientation (from -> to) so arrowheads always point toward elements:
 * - Passive elements (C, I, R): arrowhead always points TOWARD the passive element.
 * - Sources (Se, Sf): power flows from source into junctions/elements.
 * - 2-ports (TF, GY): continue power-through direction (in -> TF/GY -> out).
 * - Junction-to-junction: flows from source side toward downstream side.
 */
export function resolveDefaultBondDirection(
  model: BGModel,
  firstId: string,
  secondId: string
): { from: string; to: string } {
  const first = model.nodes.find((n) => n.id === firstId);
  const second = model.nodes.find((n) => n.id === secondId);
  if (!first || !second) return { from: firstId, to: secondId };

  const firstIsSource = SOURCE_TYPES.has(first.type);
  const secondIsSource = SOURCE_TYPES.has(second.type);
  if (firstIsSource && !secondIsSource) return { from: first.id, to: second.id };
  if (secondIsSource && !firstIsSource) return { from: second.id, to: first.id };

  const firstIsPassive = PASSIVE_TYPES.has(first.type);
  const secondIsPassive = PASSIVE_TYPES.has(second.type);
  if (firstIsPassive && !secondIsPassive) return { from: second.id, to: first.id };
  if (secondIsPassive && !firstIsPassive) return { from: first.id, to: second.id };

  const firstIsTwoPort = TWO_PORT_TYPES.has(first.type);
  const secondIsTwoPort = TWO_PORT_TYPES.has(second.type);
  if (firstIsTwoPort !== secondIsTwoPort) {
    const twoPort = firstIsTwoPort ? first : second;
    const other = firstIsTwoPort ? second : first;
    let incoming = 0;
    let outgoing = 0;
    for (const b of model.bonds) {
      if (b.to === twoPort.id) incoming += 1;
      if (b.from === twoPort.id) outgoing += 1;
    }
    if (incoming > outgoing) return { from: twoPort.id, to: other.id };
    if (outgoing > incoming) return { from: other.id, to: twoPort.id };
  }

  const dist = computeSourceDistances(model);
  const dFirst = dist.get(first.id);
  const dSecond = dist.get(second.id);
  if (dFirst !== undefined && dSecond === undefined) {
    return { from: first.id, to: second.id };
  }
  if (dSecond !== undefined && dFirst === undefined) {
    return { from: second.id, to: first.id };
  }
  if (dFirst !== undefined && dSecond !== undefined && dFirst !== dSecond) {
    return dFirst < dSecond
      ? { from: first.id, to: second.id }
      : { from: second.id, to: first.id };
  }

  if (firstIsTwoPort !== secondIsTwoPort) {
    const dx = second.x - first.x;
    if (Math.abs(dx) > 24) {
      return dx > 0 ? { from: first.id, to: second.id } : { from: second.id, to: first.id };
    }
    const dy = second.y - first.y;
    if (Math.abs(dy) > 24) {
      return dy > 0 ? { from: first.id, to: second.id } : { from: second.id, to: first.id };
    }
  }

  return { from: first.id, to: second.id };
}


/**
 * Authentic Karnopp-Margolis-Rosenberg Sequential Causality Assignment Procedure (SCAP).
 *
 * Sign/stroke convention (standard bond graph notation):
 * - A causal stroke at node U means EFFORT enters U (and FLOW leaves U).
 * - Se outputs effort -> stroke AWAY from Se.
 * - Sf outputs flow -> stroke AT Sf.
 * - C (integral) outputs effort -> stroke AWAY from C.
 * - I (integral) outputs flow -> stroke AT I.
 * - 0-junction: EXACTLY ONE stroke AT the 0-junction; all others AWAY.
 * - 1-junction: EXACTLY ONE stroke AWAY from the 1-junction; all others AT.
 * - TF (2-port): ONE stroke AT TF, ONE stroke AWAY from TF.
 * - GY (2-port): BOTH strokes AT GY, OR BOTH strokes AWAY from GY.
 */
export function assignCausality(model: BGModel): CausalityResult {
  const nodes = model.nodes;
  const bonds = [...model.bonds]
    .filter((b) => b.from !== b.to)
    .sort((a, b) => a.index - b.index);

  if (nodes.length === 0 || bonds.length === 0) {
    return {
      status: 'empty',
      assigned: {},
      storage: {},
      conflictBondIds: [],
      conflictNodeIds: [],
      issues: [],
      complete: false,
    };
  }

  const nodeMap = new Map<string, BGNode>(nodes.map((n) => [n.id, n]));
  const adj = buildAdjacency(model);
  const assigned: Record<string, CausalEnd> = {};
  const conflictBondSet = new Set<string>();
  const conflictNodeSet = new Set<string>();
  const issues: CausalityIssue[] = [];

  const recordConflict = (message: string, bondIds: string[], nodeIds: string[]) => {
    const key = message + ':' + [...bondIds].sort().join(',');
    if (issues.some((i) => i.kind === 'conflict' && i.message + ':' + [...i.bondIds].sort().join(',') === key)) {
      return;
    }
    bondIds.forEach((id) => conflictBondSet.add(id));
    nodeIds.forEach((id) => conflictNodeSet.add(id));
    issues.push({ kind: 'conflict', message, bondIds, nodeIds });
  };

  /**
   * Attempt to assign a bond's causal end. Returns true if newly assigned.
   * If already assigned differently, records a conflict.
   */
  const setBond = (bond: BGBond, end: CausalEnd, reason: string): boolean => {
    const existing = assigned[bond.id];
    if (existing !== undefined) {
      if (existing !== end) {
        recordConflict(
          `Conflit causal sur la liaison ${bond.index} : ${reason}.`,
          [bond.id],
          [bond.from, bond.to]
        );
      }
      return false;
    }
    assigned[bond.id] = end;
    return true;
  };

  const propagate = () => {
    let changed = true;
    let guard = 0;
    while (changed && guard++ < 500) {
      changed = false;

      for (const node of nodes) {
        const inc = adj.get(node.id) ?? [];
        if (inc.length === 0) continue;

        if (node.type === '0') {
          const atBonds = inc.filter((b) => assigned[b.id] !== undefined && strokeRelativeToNode(b, node.id, assigned[b.id]) === 'at');
          const unassigned = inc.filter((b) => assigned[b.id] === undefined);

          if (atBonds.length > 1) {
            recordConflict(
              `La jonction 0 reçoit plusieurs efforts (liaisons ${atBonds.map((b) => b.index).join(', ')}).`,
              atBonds.map((b) => b.id),
              [node.id]
            );
          } else if (atBonds.length === 1 && unassigned.length > 0) {
            for (const b of unassigned) {
              if (setBond(b, endRelativeToNode(b, node.id, 'away'), `jonction 0 déjà pilotée par la liaison ${atBonds[0].index}`)) {
                changed = true;
              }
            }
          } else if (atBonds.length === 0 && unassigned.length === 1) {
            if (setBond(unassigned[0], endRelativeToNode(unassigned[0], node.id, 'at'), `la jonction 0 exige une entrée d’effort`)) {
              changed = true;
            }
          } else if (atBonds.length === 0 && unassigned.length === 0 && inc.length > 0) {
            recordConflict(
              `La jonction 0 n’a aucune entrée d’effort.`,
              inc.map((b) => b.id),
              [node.id]
            );
          }
        } else if (node.type === '1') {
          const awayBonds = inc.filter((b) => assigned[b.id] !== undefined && strokeRelativeToNode(b, node.id, assigned[b.id]) === 'away');
          const unassigned = inc.filter((b) => assigned[b.id] === undefined);

          if (awayBonds.length > 1) {
            recordConflict(
              `La jonction 1 reçoit plusieurs flux (liaisons ${awayBonds.map((b) => b.index).join(', ')}).`,
              awayBonds.map((b) => b.id),
              [node.id]
            );
          } else if (awayBonds.length === 1 && unassigned.length > 0) {
            for (const b of unassigned) {
              if (setBond(b, endRelativeToNode(b, node.id, 'at'), `jonction 1 déjà pilotée par la liaison ${awayBonds[0].index}`)) {
                changed = true;
              }
            }
          } else if (awayBonds.length === 0 && unassigned.length === 1) {
            if (setBond(unassigned[0], endRelativeToNode(unassigned[0], node.id, 'away'), `la jonction 1 exige une entrée de flux`)) {
              changed = true;
            }
          } else if (awayBonds.length === 0 && unassigned.length === 0 && inc.length > 0) {
            recordConflict(
              `La jonction 1 n’a aucune entrée de flux.`,
              inc.map((b) => b.id),
              [node.id]
            );
          }
        } else if (node.type === 'TF' && inc.length === 2) {
          const [b1, b2] = inc;
          const a1 = assigned[b1.id];
          const a2 = assigned[b2.id];
          if (a1 !== undefined && a2 === undefined) {
            const p1 = strokeRelativeToNode(b1, node.id, a1);
            const targetP2 = p1 === 'at' ? 'away' : 'at';
            if (setBond(b2, endRelativeToNode(b2, node.id, targetP2), `TF impose deux traits opposés`)) {
              changed = true;
            }
          } else if (a2 !== undefined && a1 === undefined) {
            const p2 = strokeRelativeToNode(b2, node.id, a2);
            const targetP1 = p2 === 'at' ? 'away' : 'at';
            if (setBond(b1, endRelativeToNode(b1, node.id, targetP1), `TF impose deux traits opposés`)) {
              changed = true;
            }
          } else if (a1 !== undefined && a2 !== undefined) {
            const p1 = strokeRelativeToNode(b1, node.id, a1);
            const p2 = strokeRelativeToNode(b2, node.id, a2);
            if (p1 === p2) {
              recordConflict(
                `Le transformateur « ${node.label || 'TF'} » exige un trait proche et un trait éloigné.`,
                [b1.id, b2.id],
                [node.id]
              );
            }
          }
        } else if (node.type === 'GY' && inc.length === 2) {
          const [b1, b2] = inc;
          const a1 = assigned[b1.id];
          const a2 = assigned[b2.id];
          if (a1 !== undefined && a2 === undefined) {
            const p1 = strokeRelativeToNode(b1, node.id, a1);
            if (setBond(b2, endRelativeToNode(b2, node.id, p1), `GY impose deux traits identiques`)) {
              changed = true;
            }
          } else if (a2 !== undefined && a1 === undefined) {
            const p2 = strokeRelativeToNode(b2, node.id, a2);
            if (setBond(b1, endRelativeToNode(b1, node.id, p2), `GY impose deux traits identiques`)) {
              changed = true;
            }
          } else if (a1 !== undefined && a2 !== undefined) {
            const p1 = strokeRelativeToNode(b1, node.id, a1);
            const p2 = strokeRelativeToNode(b2, node.id, a2);
            if (p1 !== p2) {
              recordConflict(
                `Le gyrateur « ${node.label || 'GY'} » exige deux traits proches ou deux traits éloignés.`,
                [b1.id, b2.id],
                [node.id]
              );
            }
          }
        }
      }
    }
  };

  for (const node of nodes) {
    const inc = adj.get(node.id) ?? [];
    if (node.type === 'Se') {
      for (const b of inc) {
        setBond(b, endRelativeToNode(b, node.id, 'away'), `la source d’effort impose l’effort`);
        propagate();
      }
    } else if (node.type === 'Sf') {
      for (const b of inc) {
        setBond(b, endRelativeToNode(b, node.id, 'at'), `la source de flux impose le flux`);
        propagate();
      }
    }
  }

  for (const node of nodes) {
    const inc = adj.get(node.id) ?? [];
    if (node.type === 'I') {
      for (const b of inc) {
        if (assigned[b.id] === undefined) {
          setBond(b, endRelativeToNode(b, node.id, 'at'), `causalité intégrale préférée sur I`);
          propagate();
        }
      }
    } else if (node.type === 'C') {
      for (const b of inc) {
        if (assigned[b.id] === undefined) {
          setBond(b, endRelativeToNode(b, node.id, 'away'), `causalité intégrale préférée sur C`);
          propagate();
        }
      }
    }
  }

  for (const b of bonds) {
    if (assigned[b.id] === undefined && b.manualCausal !== undefined) {
      const fromNode = nodeMap.get(b.from);
      const toNode = nodeMap.get(b.to);
      if (fromNode && toNode) {
        setBond(b, b.manualCausal, `choix manuel sur la liaison ${b.index}`);
        propagate();
      }
    }
  }

  for (const node of nodes) {
    if (node.type !== 'R') continue;
    const inc = adj.get(node.id) ?? [];
    for (const b of inc) {
      if (assigned[b.id] === undefined) {
        const preferred = b.manualCausal ?? endRelativeToNode(b, node.id, 'away');
        setBond(b, preferred, `causalité arbitraire sur R`);
        propagate();
      }
    }
  }

  for (const b of bonds) {
    if (assigned[b.id] === undefined) {
      const preferred = b.manualCausal ?? 'to';
      setBond(b, preferred, `résolution de boucle sur la liaison ${b.index}`);
      propagate();
    }
  }

  const storage: Record<string, StorageCausality> = {};
  for (const node of nodes) {
    if (node.type !== 'C' && node.type !== 'I') continue;
    const inc = adj.get(node.id) ?? [];
    if (inc.length === 0) {
      storage[node.id] = 'unassigned';
      continue;
    }
    const b = inc[0];
    const end = assigned[b.id];
    if (!end) {
      storage[node.id] = 'unassigned';
      continue;
    }
    const pos = strokeRelativeToNode(b, node.id, end);
    const isIntegral = (node.type === 'C' && pos === 'away') || (node.type === 'I' && pos === 'at');
    storage[node.id] = isIntegral ? 'integral' : 'derivative';
    if (!isIntegral) {
      issues.push({
        kind: 'derivative',
        message: `${node.type} : ${node.label} est en causalité dérivée.`,
        bondIds: [b.id],
        nodeIds: [node.id],
      });
    }
  }

  for (const node of nodes) {
    const inc = adj.get(node.id) ?? [];
    if ((node.type === 'TF' || node.type === 'GY') && inc.length !== 2) {
      issues.push({
        kind: 'incomplete',
        message: `${node.type} : ${node.label} attend 2 liaisons (${inc.length} connectée).`,
        bondIds: inc.map((b) => b.id),
        nodeIds: [node.id],
      });
    } else if (inc.length === 0) {
      issues.push({
        kind: 'incomplete',
        message: `${node.type} : ${node.label} est déconnecté.`,
        bondIds: [],
        nodeIds: [node.id],
      });
    } else if ((node.type === 'Se' || node.type === 'Sf' || node.type === 'C' || node.type === 'I' || node.type === 'R') && inc.length > 1) {
      issues.push({
        kind: 'conflict',
        message: `L’élément 1-port ${node.type} : ${node.label} possède ${inc.length} liaisons (1 attendue).`,
        bondIds: inc.map((b) => b.id),
        nodeIds: [node.id],
      });
      inc.forEach((b) => conflictBondSet.add(b.id));
      conflictNodeSet.add(node.id);
    }
  }

  const complete = bonds.every((b) => assigned[b.id] !== undefined);
  const hasConflict = issues.some((i) => i.kind === 'conflict');
  const hasDerivative = issues.some((i) => i.kind === 'derivative');
  const hasIncomplete = issues.some((i) => i.kind === 'incomplete') || !complete;

  let status: CausalityResult['status'] = 'valid';
  if (hasConflict) status = 'conflict';
  else if (hasIncomplete) status = 'incomplete';
  else if (hasDerivative) status = 'derivative';

  return {
    status,
    assigned,
    storage,
    conflictBondIds: [...conflictBondSet],
    conflictNodeIds: [...conflictNodeSet],
    issues,
    complete,
  };
}

function collectCoherentCausalTargets(
  model: BGModel,
  anchorBondId: string,
  targetEnd: CausalEnd
): Map<string, CausalEnd> {
  const nodeMap = new Map<string, BGNode>(model.nodes.map((n) => [n.id, n]));
  const adj = buildAdjacency(model);
  const targets = new Map<string, CausalEnd>([[anchorBondId, targetEnd]]);
  const queue: string[] = [anchorBondId];

  while (queue.length > 0) {
    const bId = queue.shift()!;
    const bond = model.bonds.find((b) => b.id === bId);
    const end = targets.get(bId);
    if (!bond || !end) continue;

    for (const nodeId of [bond.from, bond.to]) {
      const node = nodeMap.get(nodeId);
      if (!node || (node.type !== 'TF' && node.type !== 'GY')) continue;
      const inc = adj.get(nodeId) ?? [];
      if (inc.length !== 2) continue;
      const partner = inc.find((other) => other.id !== bId);
      if (!partner) continue;

      const relPos = strokeRelativeToNode(bond, nodeId, end);
      const partnerPos: 'at' | 'away' =
        node.type === 'GY' ? relPos : relPos === 'at' ? 'away' : 'at';
      const partnerEnd = endRelativeToNode(partner, nodeId, partnerPos);
      if (!targets.has(partner.id)) {
        targets.set(partner.id, partnerEnd);
        queue.push(partner.id);
      }
    }
  }

  return targets;
}

function isIntegralPreserved(
  model: BGModel,
  before: CausalityResult,
  after: CausalityResult
): boolean {
  if (after.status === 'conflict') return false;
  for (const n of model.nodes) {
    if (n.type !== 'C' && n.type !== 'I') continue;
    if (before.storage[n.id] === 'integral' && after.storage[n.id] !== 'integral') {
      return false;
    }
  }
  return true;
}

/**
 * Toggles causality on a bond adjacent to R, TF, or GY coherently (including before & after TF/GY)
 * while guaranteeing that all C and I elements stay in integral causality and no conflict occurs.
 * Returns updated bonds array if a valid alternative exists, or null otherwise.
 */
export function toggleCausalityForBond(model: BGModel, bondId: string): BGBond[] | null {
  const bond = model.bonds.find((b) => b.id === bondId);
  if (!bond) return null;

  const fromNode = model.nodes.find((n) => n.id === bond.from);
  const toNode = model.nodes.find((n) => n.id === bond.to);
  const eligible =
    fromNode?.type === 'R' ||
    toNode?.type === 'R' ||
    fromNode?.type === 'TF' ||
    toNode?.type === 'TF' ||
    fromNode?.type === 'GY' ||
    toNode?.type === 'GY';
  if (!eligible) return null;

  const cur = assignCausality(model);
  if (cur.status === 'conflict') return null;

  const curEnd = cur.assigned[bondId];
  if (!curEnd) return null;
  const nextEnd: CausalEnd = curEnd === 'from' ? 'to' : 'from';
  const targets = collectCoherentCausalTargets(model, bondId, nextEnd);

  // Attempt 1: apply coherent targets while keeping non-conflicting manual choices
  const attemptKeep = model.bonds.map((b) =>
    targets.has(b.id) ? { ...b, manualCausal: targets.get(b.id) } : { ...b }
  );
  const resKeep = assignCausality({ ...model, bonds: attemptKeep });
  if (
    resKeep.assigned[bondId] === nextEnd &&
    isIntegralPreserved(model, cur, resKeep)
  ) {
    return attemptKeep;
  }

  // Attempt 2: clear stale manualCausal on other coupled bonds so R/TF/GY can adapt coherently
  const attemptClean = model.bonds.map((b) =>
    targets.has(b.id)
      ? { ...b, manualCausal: targets.get(b.id) }
      : { ...b, manualCausal: undefined }
  );
  const resClean = assignCausality({ ...model, bonds: attemptClean });
  if (
    resClean.assigned[bondId] === nextEnd &&
    isIntegralPreserved(model, cur, resClean)
  ) {
    return attemptClean;
  }

  return null;
}

export function canToggleCausalityForBond(model: BGModel, bondId: string): boolean {
  return toggleCausalityForBond(model, bondId) !== null;
}

/**
 * Toggles causality directly on an R, TF, or GY element (updating both sides of TF/GY coherently).
 */
export function toggleCausalityForNode(model: BGModel, nodeId: string): BGBond[] | null {
  const node = model.nodes.find((n) => n.id === nodeId);
  if (!node || (node.type !== 'R' && node.type !== 'TF' && node.type !== 'GY')) {
    return null;
  }
  const inc = model.bonds
    .filter((b) => b.from === nodeId || b.to === nodeId)
    .sort((a, b) => a.index - b.index);
  if (inc.length === 0) return null;
  return toggleCausalityForBond(model, inc[0].id);
}

export function canToggleCausalityForNode(model: BGModel, nodeId: string): boolean {
  return toggleCausalityForNode(model, nodeId) !== null;
}


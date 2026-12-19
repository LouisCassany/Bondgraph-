import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignCausality,
  canToggleCausalityForNode,
  resolveDefaultBondDirection,
  strokeRelativeToNode,
  toggleCausalityForBond,
  toggleCausalityForNode,
} from './causality';
import { PRESETS } from './presets';
import {
  analyzeForSchematic,
  extractSchematicLegend,
  formatElementNotation,
  getDefaultNodeDomain,
  resolveNodeDomain,
  resolveSchematicDomain,
  schematicSymbolLabel,
} from './schematic';

test('formatElementNotation renders Se : f and C : 1/k cleanly', () => {
  const msd = PRESETS.find((p) => p.id === 'msd')!.model;
  const se = msd.nodes.find((n) => n.type === 'Se')!;
  const c = msd.nodes.find((n) => n.type === 'C')!;
  const j1 = msd.nodes.find((n) => n.type === '1')!;
  assert.equal(formatElementNotation(se), 'Se : F');
  assert.equal(formatElementNotation(c), 'C : 1/k');
  assert.equal(formatElementNotation(j1), '1');
});

test('schematicSymbolLabel unwraps 1/k to k for mechanical and mixed labels', () => {
  const msd = PRESETS.find((p) => p.id === 'msd')!.model;
  const c = msd.nodes.find((n) => n.type === 'C')!;
  assert.equal(schematicSymbolLabel(c, 'mechanical'), 'k');
  assert.equal(schematicSymbolLabel(c, 'mixed'), 'k');
  assert.equal(schematicSymbolLabel({ ...c, domain: 'electrical' }, 'electrical'), '1/k');
});

test('resolveNodeDomain respects explicit per-element nature (amortisseur vs résistance)', () => {
  assert.equal(
    resolveNodeDomain({ id: 'r1', type: 'R', domain: 'electrical', label: 'b', x: 0, y: 0, value: 1 }),
    'electrical'
  );
  assert.equal(
    resolveNodeDomain({ id: 'r2', type: 'R', domain: 'mechanical', label: 'R', x: 0, y: 0, value: 1 }),
    'mechanical'
  );
});

test('PRESETS contains exactly Masse–Ressort–Amortisseur, RLC, and MCC', () => {
  assert.deepEqual(
    PRESETS.map((p) => p.id),
    ['msd', 'rlc', 'dc-motor']
  );
  assert.equal(resolveSchematicDomain(PRESETS.find((p) => p.id === 'msd')!.model), 'mechanical');
  assert.equal(resolveSchematicDomain(PRESETS.find((p) => p.id === 'rlc')!.model), 'electrical');
  assert.equal(resolveSchematicDomain(PRESETS.find((p) => p.id === 'dc-motor')!.model), 'mixed');
});

test('resolveSchematicDomain automatically detects custom GY models as mixed', () => {
  assert.equal(
    resolveSchematicDomain({
      name: 'Custom MCC',
      defaultDomain: 'electrical',
      nodes: [{ id: 'g1', type: 'GY', label: 'K', x: 0, y: 0, value: 1 }],
      bonds: [],
    }),
    'mixed'
  );
});

test('analyzeForSchematic classifies all 3 presets into valid schematic topologies', () => {
  const msd = analyzeForSchematic(PRESETS.find((p) => p.id === 'msd')!.model);
  assert.equal(msd.kind, 'single-1');
  assert.equal(msd.stages[0].inertias.length, 1);
  assert.equal(msd.stages[0].capacitors.length, 1);
  assert.equal(msd.stages[0].resistors.length, 1);

  const rlc = analyzeForSchematic(PRESETS.find((p) => p.id === 'rlc')!.model);
  assert.equal(rlc.kind, 'single-1');

  const motor = analyzeForSchematic(PRESETS.find((p) => p.id === 'dc-motor')!.model);
  assert.equal(motor.kind, 'coupled-two-port');
  assert.equal(motor.transducer?.type, 'GY');
});

test('All French presets retain valid integral causality', () => {
  for (const preset of PRESETS) {
    const res = assignCausality(preset.model);
    assert.equal(res.status, 'valid', `Preset ${preset.id} must have valid causality`);
  }
});

test('resolveDefaultBondDirection points arrowheads toward C/I/R elements regardless of click order', () => {
  const model = {
    name: 'Test',
    nodes: [
      { id: 'se1', type: 'Se' as const, label: 'F', x: 0, y: 0, value: 1 },
      { id: 'sf1', type: 'Sf' as const, label: 'v', x: 0, y: 80, value: 1 },
      { id: 'j1', type: '1' as const, label: '1', x: 100, y: 0, value: 1 },
      { id: 'j0', type: '0' as const, label: '0', x: 300, y: 0, value: 1 },
      { id: 'c1', type: 'C' as const, label: '1/k', x: 100, y: 100, value: 1 },
      { id: 'r1', type: 'R' as const, label: 'b', x: 200, y: 100, value: 1 },
      { id: 'i1', type: 'I' as const, label: 'm', x: 100, y: -100, value: 1 },
      { id: 'gy1', type: 'GY' as const, label: 'K', x: 200, y: 0, value: 1 },
    ],
    bonds: [{ id: 'b1', index: 1, from: 'se1', to: 'j1' }],
  };

  assert.deepEqual(resolveDefaultBondDirection(model, 'j1', 'se1'), { from: 'se1', to: 'j1' });
  assert.deepEqual(resolveDefaultBondDirection(model, 'j0', 'sf1'), { from: 'sf1', to: 'j0' });
  assert.deepEqual(resolveDefaultBondDirection(model, 'c1', 'j1'), { from: 'j1', to: 'c1' });
  assert.deepEqual(resolveDefaultBondDirection(model, 'r1', 'j1'), { from: 'j1', to: 'r1' });
  assert.deepEqual(resolveDefaultBondDirection(model, 'i1', 'j1'), { from: 'j1', to: 'i1' });
  assert.deepEqual(resolveDefaultBondDirection(model, 'j0', 'j1'), { from: 'j1', to: 'j0' });

  const withGyIn = {
    ...model,
    bonds: [...model.bonds, { id: 'b2', index: 2, from: 'j1', to: 'gy1' }],
  };
  assert.deepEqual(resolveDefaultBondDirection(withGyIn, 'j0', 'gy1'), { from: 'gy1', to: 'j0' });
  assert.deepEqual(resolveDefaultBondDirection(withGyIn, 'gy1', 'j0'), { from: 'gy1', to: 'j0' });
});

test('toggleCausalityForNode coherently flips before/after GY and TF while keeping C and I integral', () => {
  // Model with causal degree of freedom on GY + R1/R2 + integral C
  const gyModel = {
    name: 'GY + C',
    nodes: [
      { id: 'se1', type: 'Se' as const, label: 'U', x: -200, y: 0, value: 1 },
      { id: 'j1e', type: '1' as const, label: '1', x: -100, y: 0, value: 0 },
      { id: 'r1', type: 'R' as const, label: 'R', x: -100, y: -100, value: 1 },
      { id: 'gy1', type: 'GY' as const, label: 'K', x: 0, y: 0, value: 1 },
      { id: 'j1m', type: '1' as const, label: '1', x: 100, y: 0, value: 0 },
      { id: 'c1', type: 'C' as const, label: '1/k', x: 100, y: 100, value: 1 },
      { id: 'r2', type: 'R' as const, label: 'b', x: 200, y: 0, value: 1 },
    ],
    bonds: [
      { id: 'b1', index: 1, from: 'se1', to: 'j1e' },
      { id: 'b2', index: 2, from: 'j1e', to: 'r1' },
      { id: 'b3', index: 3, from: 'j1e', to: 'gy1' },
      { id: 'b4', index: 4, from: 'gy1', to: 'j1m' },
      { id: 'b5', index: 5, from: 'j1m', to: 'c1' },
      { id: 'b6', index: 6, from: 'j1m', to: 'r2' },
    ],
  };

  const before = assignCausality(gyModel);
  assert.equal(before.status, 'valid');
  assert.equal(before.storage.c1, 'integral');
  assert.equal(canToggleCausalityForNode(gyModel, 'gy1'), true);

  const toggledBonds = toggleCausalityForNode(gyModel, 'gy1');
  assert.ok(toggledBonds);
  const afterModel = { ...gyModel, bonds: toggledBonds };
  const after = assignCausality(afterModel);
  assert.equal(after.status, 'valid');
  assert.equal(after.storage.c1, 'integral');

  // Both sides of GY (b3 before, b4 after) must have flipped coherently and remain identical relative to GY
  const b3 = afterModel.bonds.find((b) => b.id === 'b3')!;
  const b4 = afterModel.bonds.find((b) => b.id === 'b4')!;
  assert.notEqual(
    strokeRelativeToNode(b3, 'gy1', before.assigned.b3),
    strokeRelativeToNode(b3, 'gy1', after.assigned.b3)
  );
  assert.equal(
    strokeRelativeToNode(b3, 'gy1', after.assigned.b3),
    strokeRelativeToNode(b4, 'gy1', after.assigned.b4)
  );

  // Toggling TF also flips both sides coherently with opposite strokes before and after TF
  const tfModel = {
    ...gyModel,
    nodes: gyModel.nodes.map((n) => (n.id === 'gy1' ? { ...n, type: 'TF' as const, label: 'n' } : n)),
  };
  const tfBefore = assignCausality(tfModel);
  assert.equal(tfBefore.status, 'valid');
  const tfToggled = toggleCausalityForBond(tfModel, 'b3');
  assert.ok(tfToggled);
  const tfAfterModel = { ...tfModel, bonds: tfToggled };
  const tfAfter = assignCausality(tfAfterModel);
  assert.equal(tfAfter.status, 'valid');
  assert.equal(tfAfter.storage.c1, 'integral');
  const tb3 = tfAfterModel.bonds.find((b) => b.id === 'b3')!;
  const tb4 = tfAfterModel.bonds.find((b) => b.id === 'b4')!;
  assert.notEqual(
    strokeRelativeToNode(tb3, 'gy1', tfAfter.assigned.b3),
    strokeRelativeToNode(tb4, 'gy1', tfAfter.assigned.b4)
  );

  // MCC with I:L and I:J locks GY to protect integral causality of L and J
  const mcc = PRESETS.find((p) => p.id === 'dc-motor')!.model;
  assert.equal(canToggleCausalityForNode(mcc, 'gy1'), false);
  assert.equal(canToggleCausalityForNode(mcc, 'ra'), false);
});

test('getDefaultNodeDomain follows model domain context', () => {
  const rlc = PRESETS.find((p) => p.id === 'rlc')!.model;
  const msd = PRESETS.find((p) => p.id === 'msd')!.model;
  assert.equal(getDefaultNodeDomain(rlc), 'electrical');
  assert.equal(getDefaultNodeDomain(msd), 'mechanical');
});

test('extractSchematicLegend lists accurate mechanical, electrical, and loose elements', () => {
  const mcc = PRESETS.find((p) => p.id === 'dc-motor')!.model;
  const mccWithLoose = {
    ...mcc,
    nodes: [
      ...mcc.nodes,
      { id: 'c_extra', type: 'C' as const, domain: 'mechanical' as const, label: '1/k', x: 0, y: 200, value: 1 },
    ],
  };

  const legend = extractSchematicLegend(mccWithLoose);
  // 0/1 junctions excluded, all physical elements + GY included
  assert.equal(legend.length, 7);
  const byId = new Map(legend.map((item) => [item.id, item]));
  assert.equal(byId.get('se1')?.group, 'electrical');
  assert.equal(byId.get('se1')?.natureLabel, 'Source de tension');
  assert.equal(byId.get('ra')?.natureLabel, 'Résistance');
  assert.equal(byId.get('la')?.natureLabel, 'Bobine');
  assert.equal(byId.get('gy1')?.group, 'transducer');
  assert.equal(byId.get('gy1')?.natureLabel, 'Moteur / Gyrateur');
  assert.equal(byId.get('jm')?.group, 'mechanical');
  assert.equal(byId.get('jm')?.natureLabel, 'Masse / Inertie');
  assert.equal(byId.get('bm')?.natureLabel, 'Amortisseur');
  assert.equal(byId.get('c_extra')?.symbol, 'k');
  assert.equal(byId.get('c_extra')?.natureLabel, 'Ressort');
  assert.equal(byId.get('c_extra')?.isLoose, true);
});

test('analyzeForSchematic tracks direct junction connections in multi-stage graphs', () => {
  const twoStage = {
    name: 'Direct 1-0',
    nodes: [
      { id: 'j1', type: '1' as const, label: '1', x: 0, y: 0, value: 0 },
      { id: 'j0', type: '0' as const, label: '0', x: 120, y: 0, value: 0 },
      { id: 'c1', type: 'C' as const, domain: 'electrical' as const, label: 'C', x: 120, y: 80, value: 1 },
    ],
    bonds: [
      { id: 'b1', index: 1, from: 'j1', to: 'j0' },
      { id: 'b2', index: 2, from: 'j0', to: 'c1' },
    ],
  };
  const res = analyzeForSchematic(twoStage);
  assert.equal(res.kind, 'general');
  assert.equal(res.stageConnections.length, 1);
  assert.equal(res.stageConnections[0].via, undefined);
});


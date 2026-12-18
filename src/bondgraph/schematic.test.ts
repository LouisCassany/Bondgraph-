import test from 'node:test';
import assert from 'node:assert/strict';
import { assignCausality } from './causality';
import { PRESETS } from './presets';
import {
  analyzeForSchematic,
  formatElementNotation,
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

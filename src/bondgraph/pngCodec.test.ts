import assert from 'node:assert/strict';
import test from 'node:test';
import { embedModelInPng, extractModelFromPng, isPngFile } from './pngCodec';
import { PRESETS } from './presets';

// Minimal valid 1x1 transparent PNG
const MINIMAL_PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10,
  0, 0, 0, 13, 73, 72, 68, 82,
  0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0,
  31, 21, 196, 137,
  0, 0, 0, 11, 73, 68, 65, 84,
  120, 218, 99, 96, 0, 2, 0, 0, 5, 0, 1,
  233, 250, 220, 216,
  0, 0, 0, 0, 73, 69, 78, 68,
  174, 66, 96, 130,
]);

test('embedModelInPng and extractModelFromPng round-trip full Unicode French model', () => {
  const mcc = PRESETS.find((p) => p.id === 'dc-motor')!.model;
  const embedded = embedModelInPng(MINIMAL_PNG, mcc);

  assert.equal(isPngFile(embedded), true);
  // Ends with IEND chunk
  const tail = embedded.subarray(embedded.length - 8);
  assert.deepEqual([...tail], [73, 69, 78, 68, 174, 66, 96, 130]);

  const extracted = extractModelFromPng(embedded);
  assert.ok(extracted);
  assert.equal(extracted.name, mcc.name);
  assert.equal(extracted.nodes.length, mcc.nodes.length);
  assert.equal(extracted.bonds.length, mcc.bonds.length);
  assert.deepEqual(extracted.nodes, mcc.nodes);
  assert.deepEqual(extracted.bonds, mcc.bonds);
});

test('re-embedding replaces previous bondgraph chunk without duplicating', () => {
  const m1 = PRESETS[0].model;
  const m2 = PRESETS[1].model;
  const once = embedModelInPng(MINIMAL_PNG, m1);
  const twice = embedModelInPng(once, m2);

  const extracted = extractModelFromPng(twice);
  assert.ok(extracted);
  assert.equal(extracted.name, m2.name);
  assert.equal(extracted.nodes.length, m2.nodes.length);
});

test('extractModelFromPng returns null for plain PNG or invalid data', () => {
  assert.equal(extractModelFromPng(MINIMAL_PNG), null);
  assert.equal(extractModelFromPng(new Uint8Array([1, 2, 3, 4])), null);
});

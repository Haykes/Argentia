import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importLegacy } from '../public/assets/legacy.js';

const screens = [
  { id: 'a', fields: ['Champ A', 'Champ B', 'Champ C'] },
  { id: 'b', fields: ['Zone'] },
  { id: 'c', fields: ['Autre'] },
];
const updated = '2024-06-01T04:05:06.000Z';
const backup = (audit) => ({ version: 1, heroes: [{ name: 'Test' }], audit, updated });

test('imports only audit data in catalogue order, preserving gaps, zeroes and original notes', () => {
  const source = backup({
    b: { done: true, at: '2024-05-01T08:30:55.678123+02:00' },
    a: { f2: ' 0,10 % ', f0: 0, notes: 'Texte\n<exemple>', source: 'Fichier local', done: null },
    c: { f0: '', done: false },
  });
  const copy = structuredClone(source);
  assert.deepEqual(importLegacy(source, screens), [
    { id: 'a', done: false, answers: ['0', '', ' 0,10 % '], notes: 'Texte\n<exemple>', updated, photos: [] },
    { id: 'b', done: true, answers: [''], notes: '', updated: '2024-05-01T06:30:55.678Z', photos: [] },
  ]);
  assert.deepEqual(source, copy);
});

test('preserves unverified notes from a previous review and the old observation date', () => {
  const source = backup({ c: { notes: 'À vérifier', at: '', previousAt: '2024-02-29T04:00Z' } });
  assert.deepEqual(importLegacy(source, screens), [
    {
      id: 'c',
      answers: [''],
      done: false,
      notes: 'À vérifier',
      updated: '2024-02-29T04:00:00.000Z',
      photos: [],
    },
  ]);
});

test('rejects unknown files, malformed records and otherwise partial imports', () => {
  const valid = backup({ b: { f0: 'ok' } });
  for (const value of [
    null,
    [],
    {},
    { ...valid, version: 2 },
    { ...valid, format: 'argentia' },
    { ...valid, heroes: null },
    { ...valid, updated: '2024-02-30T00:00Z' },
    backup([]),
    backup({}),
    backup({ a: { done: false } }),
    backup({ a: { at: 'invalide', done: true } }),
    backup({ a: { f0: 1, previousAt: false } }),
    backup({ a: { done: 'true' } }),
    backup({ a: { f1: [] } }),
    backup({ b: { notes: {} } }),
    backup({ ...valid.audit, c: null }),
    backup({ ...valid.audit, other: {} }),
    backup({ ...valid.audit, a: { f3: 'hors limites' } }),
    backup({ ...valid.audit, a: { f00: 'doublon' } }),
    backup(JSON.parse('{"__proto__":{},"a":{"done":true}}')),
  ])
    assert.throws(() => importLegacy(value, screens), Error);
});

test('accepts 10 000 characters per field, rejects longer text without truncating it', () => {
  const full = 'é'.repeat(10_000);
  const [row] = importLegacy(backup({ a: { f0: full, notes: full } }), screens);
  assert.equal(row.answers[0], full);
  assert.equal(row.notes, full);
  for (const key of ['notes', 'f1']) {
    assert.throws(() => importLegacy(backup({ a: { [key]: full + 'x' } }), screens), /10 000/);
  }
});

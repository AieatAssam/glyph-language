// Tests for the value layout of declared types (RFC 0116 V1, V2, V5; Decision 2): a declared type lowers to
// its flattened slots, and a constructor pushes the tag, then its fields, then zeros for the unused slots.
// Each case builds a wasm function with the toolkit and runs it in Node's engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder, Op } from '../../../toolkit/wasm-encoder.ts';
import { constructValue, slotsOf, type TagLayout } from './codegen-records.ts';

const SHAPE: TagLayout[] = [
  { fields: ['Int'] },
  { fields: ['Int', 'Int'] },
];

test('a declared parameter lowers to one i32 tag and its field slots (RFC 0116 V5, Decision 2)', () => {
  assert.deepEqual(slotsOf(SHAPE), ['i32', 'i64', 'i64']);
});

test('a bare tag only type lowers to the tag slot alone (Decision 2)', () => {
  assert.deepEqual(slotsOf([{ fields: [] }, { fields: [] }]), ['i32']);
});

test('an Int field at a position is an i64 slot, and a Bool field alone is an i32 slot (Decision 2)', () => {
  assert.deepEqual(slotsOf([{ fields: ['Bool'] }, { fields: [] }]), ['i32', 'i32']);
});

test('a position that holds an Int in one tag and a Bool in another is an i64 slot (Decision 2, see PR body)', () => {
  assert.deepEqual(slotsOf([{ fields: ['Int'] }, { fields: ['Bool'] }]), ['i32', 'i64']);
});

// Builds a module whose one function `make` pushes a constructed value of the given tag and fields, and
// returns its slots, then runs it.
async function construct(layout: TagLayout[], tag: number, args: Array<number | bigint>): Promise<unknown[]> {
  const slots = slotsOf(layout);
  const m = new ModuleBuilder();
  const code = new Op();
  constructValue(code, layout, slots, tag, (i) => {
    const v = args[i];
    if (typeof v === 'bigint') code.i64Const(v);
    else code.i32Const(v);
  });
  const make = m.addFunc([], slots, code);
  m.exportFunc('make', make);
  const bytes = m.toBytes();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const out = (instance.exports.make as () => unknown)();
  return Array.isArray(out) ? out : [out];
}

test('a constructor pushes the tag, then its fields, then zeros for unused slots (RFC 0116 V1, V5)', async () => {
  // Rect(2,3): tag 1, then the two fields, and no unused slot.
  assert.deepEqual(await construct(SHAPE, 1, [2n, 3n]), [1, 2n, 3n]);
  // Circle(2): tag 0, the field, then a zero for the unused second field slot.
  assert.deepEqual(await construct(SHAPE, 0, [2n]), [0, 2n, 0n]);
});

test('a Bool field in an i64 slot is widened to 0 or 1 (Decision 2, see PR body)', async () => {
  const layout: TagLayout[] = [{ fields: ['Int'] }, { fields: ['Bool'] }];
  assert.deepEqual(await construct(layout, 1, [1]), [1, 1n]);
  assert.deepEqual(await construct(layout, 1, [0]), [1, 0n]);
  assert.deepEqual(await construct(layout, 0, [7n]), [0, 7n]);
});

test('a bare tag constructs as its tag slot alone (RFC 0116 V2)', async () => {
  assert.deepEqual(await construct([{ fields: [] }, { fields: [] }], 1, []), [1]);
});

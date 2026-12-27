// Tests for the trap runtime (RFC 0020, TR1; RFC 0114 adds kind input; RFC 0115 adds kinds index and memory;
// RFC 0124 adds kind byte-range).
// A harness module traps with each kind, and the test checks the exit status, the single stderr line, and
// that nothing reaches stdout. The layout tests check that the fixed memory regions do not overlap and stay
// below the print runtime.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder, Op } from '../../../../toolkit/wasm-encoder.ts';
import { run } from '../../../../toolkit/run.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { TRAP_KINDS } from './types.ts';
import { addTrapRuntime, TABLE, IOVEC, NWRITTEN, LINES, TRAP_LINES_END, ENTRY_BYTES } from './rt-trap.ts';
import { PRINT_RESERVED_END } from './rt-print.ts';

// A WASI command whose _start calls trap with the kind at index `kind`.
function harness(kind: number): Uint8Array {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const start = m.addFunc([], [], new Op().i32Const(kind).call(rt.trap));
  m.exportFunc('_start', start);
  return m.toBytes();
}

TRAP_KINDS.forEach((kind, k) => {
  test(`trap kind ${k} (${kind}) writes one stderr line and exits 1`, async () => {
    const bytes = harness(k);
    assert.ok(validate(bytes).ok);
    const r = await run(bytes);
    assert.equal(r.exitCode, 1);
    assert.equal(r.stderr, `trap: ${kind}\n`);
    assert.equal(r.stdout, '');
  });
});

test('the table ends before the iovec starts, with eight entries of 8 bytes', () => {
  assert.equal(TABLE, 0);
  assert.equal(TRAP_KINDS.length, 8);
  assert.ok(TABLE + TRAP_KINDS.length * ENTRY_BYTES <= IOVEC);
});

test('the iovec ends before nwritten starts, and nwritten ends before the trap lines start', () => {
  assert.ok(IOVEC + 8 <= NWRITTEN);
  assert.ok(NWRITTEN + 4 <= LINES);
});

test('the trap lines end below PRINT_RESERVED_END, at byte 213 for the eight kinds', () => {
  assert.equal(TRAP_LINES_END, 213);
  assert.ok(TRAP_LINES_END <= PRINT_RESERVED_END);
});

test('the index and memory kinds come after input, and their entries end before the iovec', () => {
  const index = TRAP_KINDS.indexOf('index');
  const memory = TRAP_KINDS.indexOf('memory');
  assert.equal(index, TRAP_KINDS.indexOf('input') + 1);
  assert.equal(memory, index + 1);
  assert.ok(TABLE + (memory + 1) * ENTRY_BYTES <= IOVEC);
});

test('the byte-range kind (RFC 0124) has an entry that ends before the iovec', () => {
  const byteRange = TRAP_KINDS.indexOf('byte-range');
  assert.equal(byteRange, 7);
  assert.ok(TABLE + (byteRange + 1) * ENTRY_BYTES <= IOVEC);
});

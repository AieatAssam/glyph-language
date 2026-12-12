// Tests for the trap runtime (RFC 0020, TR1; RFC 0114 adds kind input). A harness module traps with
// each kind, and the test checks the exit status, the single stderr line, and that nothing reaches stdout.
// The layout tests check that the fixed memory regions do not overlap and stay below the print runtime.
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

test('the table ends before the iovec starts', () => {
  assert.equal(TABLE, 0);
  assert.ok(TABLE + TRAP_KINDS.length * ENTRY_BYTES <= IOVEC);
});

test('the iovec ends before nwritten starts, and nwritten ends before the trap lines start', () => {
  assert.ok(IOVEC + 8 <= NWRITTEN);
  assert.ok(NWRITTEN + 4 <= LINES);
});

test('the trap lines end below PRINT_RESERVED_END, at byte 154 for the five kinds', () => {
  assert.equal(TRAP_LINES_END, 155);
  assert.ok(TRAP_LINES_END <= PRINT_RESERVED_END);
});

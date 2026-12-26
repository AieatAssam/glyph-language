// Tests for the heap grow step (RFC 0127, subtask 3). grow(end) is called from a function other than
// alloc, and it must make the memory cover end. The module is built in Node and instantiated with a fake
// fd_write and a proc_exit that throws, as in rt-heap.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder, Op } from '../../../../toolkit/wasm-encoder.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { addTrapRuntime } from './rt-trap.ts';
import { addHeapRuntime } from './rt-heap.ts';

const WASI = 'wasi_snapshot_preview1';

test('growth to cover an end address works when called from another function', async () => {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const h = addHeapRuntime(m, rt);
  // other(end) calls grow(end) and returns 0. It is not alloc.
  const other = m.addFunc(['i32'], ['i32'], new Op().localGet(0).call(h.grow).i32Const(0));
  m.exportFunc('other', other);
  const bytes = m.toBytes();
  const check = validate(bytes, { requireCommand: false });
  assert.ok(check.ok, check.errors.join('; '));

  const { instance } = await WebAssembly.instantiate(bytes, {
    [WASI]: {
      fd_write: () => 0,
      proc_exit: (code: number) => {
        throw new Error(`proc_exit(${code})`);
      },
    },
  });
  const ex = instance.exports as unknown as { other: (end: number) => number; memory: WebAssembly.Memory };
  // Sixty-four pages and a few bytes: well past the memory the module starts with.
  const end = 64 * 65536 + 8;
  assert.ok(ex.memory.buffer.byteLength < end, 'the test needs memory that starts smaller than end');
  assert.equal(ex.other(end), 0);
  assert.ok(ex.memory.buffer.byteLength >= end, `memory is ${ex.memory.buffer.byteLength}, want at least ${end}`);
});

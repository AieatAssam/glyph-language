// Tests for the heap runtime (RFC 0115, H1, H2, H4 and TR kind memory). Each test builds a module with
// the trap and heap runtimes, instantiates it in Node, and calls alloc and reset directly. A fake fd_write
// records standard error, and a fake proc_exit throws, so a trap ends the call with the status it carries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { addTrapRuntime, TRAP_LINES_END } from './rt-trap.ts';
import { PRINT_RESERVED_END } from './rt-print.ts';
import { INPUT_RESERVED_END } from './rt-input.ts';
import { TRAP_KINDS } from './types.ts';
import { addHeapRuntime, HEAP_BASE, HEAP_SIZE, HEAP_LIMIT } from './rt-heap.ts';

const WASI = 'wasi_snapshot_preview1';

class ProcExit extends Error {
  code: number;
  constructor(code: number) {
    super(`proc_exit(${code})`);
    this.code = code;
  }
}

interface Heap {
  alloc: (bytes: number) => number;
  reset: () => void;
  memory: WebAssembly.Memory;
  stderr: () => string;
}

async function heap(): Promise<Heap> {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const h = addHeapRuntime(m, rt);
  m.exportFunc('alloc', h.alloc);
  m.exportFunc('reset', h.reset);
  const bytes = m.toBytes();
  const check = validate(bytes, { requireCommand: false });
  assert.ok(check.ok, check.errors.join('; '));
  assert.ok(check.imports.some((i) => i.module === WASI && i.name === 'proc_exit'));

  let err = '';
  let mem: WebAssembly.Memory | undefined;
  const { instance } = await WebAssembly.instantiate(bytes, {
    [WASI]: {
      // Record the bytes that the trap writes, as fd_write would send them to standard error.
      fd_write: (_fd: number, iovs: number, _n: number, nwritten: number) => {
        const view = new DataView(mem!.buffer);
        const buf = view.getUint32(iovs, true);
        const len = view.getUint32(iovs + 4, true);
        err += new TextDecoder().decode(new Uint8Array(mem!.buffer, buf, len));
        view.setUint32(nwritten, len, true);
        return 0;
      },
      proc_exit: (code: number) => {
        throw new ProcExit(code);
      },
    },
  });
  const ex = instance.exports as unknown as {
    alloc: (bytes: number) => number;
    reset: () => void;
    memory: WebAssembly.Memory;
  };
  mem = ex.memory;
  return { alloc: ex.alloc, reset: ex.reset, memory: ex.memory, stderr: () => err };
}

// Runs f and returns the status of the proc_exit it ends with, or null if it returned normally.
function exitStatus(f: () => unknown): number | null {
  try {
    f();
    return null;
  } catch (e) {
    if (e instanceof ProcExit) return e.code;
    throw e;
  }
}

test('the first allocation starts at HEAP_BASE, and the bump pointer starts there', async () => {
  const h = await heap();
  assert.equal(h.alloc(8), HEAP_BASE);
});

test('allocations are 8-byte aligned and do not overlap', async () => {
  const h = await heap();
  const sizes = [1, 3, 8, 13, 16, 0, 5];
  let prevEnd = HEAP_BASE;
  for (const n of sizes) {
    const addr = h.alloc(n);
    assert.equal(addr % 8, 0, `size ${n} gave ${addr}`);
    assert.ok(addr >= prevEnd, `size ${n} at ${addr} overlaps the block before it, which ends at ${prevEnd}`);
    prevEnd = addr + n;
  }
});

test('a request ending exactly at HEAP_LIMIT succeeds, and one byte more traps memory', async () => {
  const h = await heap();
  assert.equal(h.alloc(HEAP_SIZE), HEAP_BASE);
  assert.equal(exitStatus(() => h.alloc(1)), 1);
  assert.equal(h.stderr(), 'trap: memory\n');
});

test('a request one byte longer than the heap traps memory without growing memory', async () => {
  const h = await heap();
  const before = h.memory.buffer.byteLength;
  assert.equal(exitStatus(() => h.alloc(HEAP_SIZE + 1)), 1);
  assert.equal(h.memory.buffer.byteLength, before);
  assert.equal(h.stderr(), 'trap: memory\n');
});

test('a negative request traps memory, and does not wrap into a small block', async () => {
  const h = await heap();
  assert.equal(exitStatus(() => h.alloc(-1)), 1);
  assert.equal(h.stderr(), 'trap: memory\n');
});

test('memory grows when a block needs more pages than the memory has', async () => {
  const h = await heap();
  const before = h.memory.buffer.byteLength;
  assert.equal(h.alloc(100000), HEAP_BASE);
  assert.ok(h.memory.buffer.byteLength > before);
  assert.ok(h.memory.buffer.byteLength >= HEAP_BASE + 100000);
});

test('reset makes the next allocation start at HEAP_BASE again', async () => {
  const h = await heap();
  assert.equal(h.alloc(16), HEAP_BASE);
  assert.equal(h.alloc(8), HEAP_BASE + 16);
  h.reset();
  assert.equal(h.alloc(8), HEAP_BASE);
});

test('the heap base is above every fixed region below it', () => {
  assert.ok(HEAP_BASE >= 340);
  assert.equal(INPUT_RESERVED_END, 340);
  assert.ok(HEAP_BASE >= INPUT_RESERVED_END);
  assert.ok(HEAP_BASE >= PRINT_RESERVED_END);
  assert.ok(HEAP_BASE >= TRAP_LINES_END);
  assert.equal(HEAP_LIMIT, HEAP_BASE + 2 ** 28);
});

test('the memory trap kind is the one at its TRAP_KINDS index', () => {
  assert.equal(TRAP_KINDS[TRAP_KINDS.indexOf('memory')], 'memory');
});

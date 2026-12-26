// Tests for the text runtime (RFC 0128, T4, T5 for ==, T7). Each test builds a module with the trap, heap and
// text runtimes, instantiates it in Node, and calls text_eq, text_at and text_len directly. Text cells are
// made by alloc, with the layout of rt-text.ts: an i64 byte count, then the bytes. A fake fd_write records
// standard error, and a fake proc_exit throws, so a trap ends the call with the status it carries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { addTrapRuntime } from './rt-trap.ts';
import { addHeapRuntime } from './rt-heap.ts';
import { addTextRuntime, TEXT_HEADER } from './rt-text.ts';

const WASI = 'wasi_snapshot_preview1';

class ProcExit extends Error {
  code: number;
  constructor(code: number) {
    super(`proc_exit(${code})`);
    this.code = code;
  }
}

interface Text {
  // Makes a text cell holding the given bytes, and returns its address.
  cell: (bytes: number[]) => number;
  eq: (a: number, b: number) => number;
  at: (t: number, i: number | bigint) => bigint;
  len: (t: number) => bigint;
  stderr: () => string;
}

async function text(): Promise<Text> {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const h = addHeapRuntime(m, rt);
  const t = addTextRuntime(m, rt);
  m.exportFunc('alloc', h.alloc);
  m.exportFunc('text_eq', t.eq);
  m.exportFunc('text_at', t.at);
  m.exportFunc('text_len', t.len);
  const bytes = m.toBytes();
  const check = validate(bytes, { requireCommand: false });
  assert.ok(check.ok, check.errors.join('; '));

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
    text_eq: (a: number, b: number) => number;
    text_at: (t: number, i: bigint) => bigint;
    text_len: (t: number) => bigint;
    memory: WebAssembly.Memory;
  };
  mem = ex.memory;
  return {
    cell(bytes: number[]) {
      const addr = ex.alloc(TEXT_HEADER + bytes.length);
      const view = new DataView(mem!.buffer);
      view.setBigInt64(addr, BigInt(bytes.length), true);
      new Uint8Array(mem!.buffer).set(bytes, addr + TEXT_HEADER);
      return addr;
    },
    eq: ex.text_eq,
    at: (t, i) => ex.text_at(t, BigInt(i)),
    len: ex.text_len,
    stderr: () => err,
  };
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

const bytesOf = (s: string) => [...new TextEncoder().encode(s)];

test('text_len gives the byte count, 0 for the empty text', async () => {
  const t = await text();
  assert.equal(t.len(t.cell([])), 0n);
  assert.equal(t.len(t.cell(bytesOf('a'))), 1n);
  assert.equal(t.len(t.cell(bytesOf('hello'))), 5n);
});

test('text_len counts bytes, not characters', async () => {
  const t = await text();
  assert.equal(t.len(t.cell(bytesOf('é'))), 2n);
});

test('text_at gives each byte as an Int, starting at index 0', async () => {
  const t = await text();
  const s = t.cell(bytesOf('AB'));
  assert.equal(t.at(s, 0), 65n);
  assert.equal(t.at(s, 1), 66n);
});

test('text_at gives bytes above 127 as values from 128 to 255, not negative', async () => {
  const t = await text();
  const s = t.cell([0x00, 0x7f, 0x80, 0xff]);
  assert.equal(t.at(s, 0), 0n);
  assert.equal(t.at(s, 1), 127n);
  assert.equal(t.at(s, 2), 128n);
  assert.equal(t.at(s, 3), 255n);
});

test('text_at traps index at len, one past the last byte', async () => {
  const t = await text();
  const s = t.cell(bytesOf('ab'));
  assert.equal(exitStatus(() => t.at(s, 2)), 1);
  assert.equal(t.stderr(), 'trap: index\n');
});

test('text_at traps index for a negative index', async () => {
  const t = await text();
  const s = t.cell(bytesOf('ab'));
  assert.equal(exitStatus(() => t.at(s, -1)), 1);
  assert.equal(t.stderr(), 'trap: index\n');
});

test('text_at traps index for the least and greatest 64-bit indexes', async () => {
  const t = await text();
  const s = t.cell(bytesOf('ab'));
  assert.equal(exitStatus(() => t.at(s, -(2n ** 63n))), 1);
  assert.equal(exitStatus(() => t.at(s, 2n ** 63n - 1n)), 1);
  assert.equal(t.stderr(), 'trap: index\ntrap: index\n');
});

test('text_at on the empty text traps index for every index', async () => {
  const t = await text();
  const s = t.cell([]);
  assert.equal(exitStatus(() => t.at(s, 0)), 1);
  assert.equal(t.stderr(), 'trap: index\n');
});

test('text_eq is 1 for equal bytes, including two empty texts', async () => {
  const t = await text();
  assert.equal(t.eq(t.cell(bytesOf('ab')), t.cell(bytesOf('ab'))), 1);
  assert.equal(t.eq(t.cell([]), t.cell([])), 1);
});

test('text_eq is 0 for texts of different lengths, even when one is a prefix of the other', async () => {
  const t = await text();
  assert.equal(t.eq(t.cell(bytesOf('ab')), t.cell(bytesOf('abc'))), 0);
  assert.equal(t.eq(t.cell(bytesOf('abc')), t.cell(bytesOf('ab'))), 0);
  assert.equal(t.eq(t.cell([]), t.cell(bytesOf('a'))), 0);
});

test('text_eq is 0 for same-length texts that differ in the first, a middle or the last byte', async () => {
  const t = await text();
  const base = bytesOf('abcd');
  assert.equal(t.eq(t.cell(base), t.cell(bytesOf('xbcd'))), 0);
  assert.equal(t.eq(t.cell(base), t.cell(bytesOf('axcd'))), 0);
  assert.equal(t.eq(t.cell(base), t.cell(bytesOf('abcx'))), 0);
});

test('text_eq compares all eight bytes of a longer text', async () => {
  const t = await text();
  const a = bytesOf('0123456789abcdef!');
  const b = bytesOf('0123456789abcdef?');
  assert.equal(t.eq(t.cell(a), t.cell(a)), 1);
  assert.equal(t.eq(t.cell(a), t.cell(b)), 0);
});

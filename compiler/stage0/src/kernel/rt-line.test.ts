// Tests for read_line (RFC 0127, L3 to L5; Conflicts 3 to 5). Each test builds the module that line()
// needs, with the imports and functions in the order the compiler adds them, and calls read_line in Node.
// A fake fd_read serves a fixed stdin one byte per call. A fake fd_write records standard error, and a
// fake proc_exit throws, so a trap ends the call with an exception that carries its status.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { addTrapRuntime } from './rt-trap.ts';
import { addInputRuntime, addByteReader } from './rt-input.ts';
import { addHeapRuntime, HEAP_BASE } from './rt-heap.ts';
import { addReadLine } from './rt-line.ts';

const WASI = 'wasi_snapshot_preview1';

class ProcExit extends Error {
  code: number;
  constructor(code: number) {
    super(`proc_exit(${code})`);
    this.code = code;
  }
}

interface Line {
  // Byte offset of the value, and its byte length.
  at: number;
  len: number;
  // The bytes, decoded as UTF-8. The tests use ASCII and CR, so this is exact.
  text: string;
}

interface Reader {
  call: () => Line;
  stderr: () => string;
}

function reader(stdin: string): Reader {
  const m = new ModuleBuilder();
  const input = addInputRuntime(m);
  const rt = addTrapRuntime(m);
  const bytes = addByteReader(m, input);
  const heap = addHeapRuntime(m, rt);
  const line = addReadLine(m, rt, bytes, heap);
  m.exportFunc('read_line', line.readLine);
  const wasm = m.toBytes();
  const check = validate(wasm, { requireCommand: false });
  assert.ok(check.ok, check.errors.join('; '));
  assert.ok(check.imports.some((i) => i.module === WASI && i.name === 'fd_read'));

  const data = [...new TextEncoder().encode(stdin)];
  const host = { memory: undefined as unknown as WebAssembly.Memory, pos: 0, err: '' };
  const imports = {
    [WASI]: {
      fd_read: (fd: number, iovs: number, iovsLen: number, nread: number): number => {
        assert.equal(fd, 0);
        assert.equal(iovsLen, 1);
        const view = new DataView(host.memory.buffer);
        const buf = view.getUint32(iovs, true);
        assert.equal(view.getUint32(iovs + 4, true), 1, 'one byte per call');
        let n = 0;
        if (host.pos < data.length) {
          new Uint8Array(host.memory.buffer)[buf] = data[host.pos++];
          n = 1;
        }
        view.setUint32(nread, n, true);
        return 0;
      },
      fd_write: (fd: number, iovs: number, iovsLen: number, nwritten: number): number => {
        assert.equal(iovsLen, 1);
        const view = new DataView(host.memory.buffer);
        const buf = view.getUint32(iovs, true);
        const len = view.getUint32(iovs + 4, true);
        if (fd === 2) host.err += new TextDecoder().decode(new Uint8Array(host.memory.buffer, buf, len));
        view.setUint32(nwritten, len, true);
        return 0;
      },
      proc_exit: (code: number): void => {
        throw new ProcExit(code);
      },
    },
  };
  const { exports } = new WebAssembly.Instance(new WebAssembly.Module(wasm), imports);
  const ex = exports as unknown as { read_line: () => [number, number]; memory: WebAssembly.Memory };
  host.memory = ex.memory;
  return {
    call: () => {
      const [at, len] = ex.read_line();
      const text = new TextDecoder().decode(new Uint8Array(host.memory.buffer, at, len));
      return { at, len, text };
    },
    stderr: () => host.err,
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

test('an empty line gives the empty Text, starting at the bump pointer', () => {
  const l = reader('\n').call();
  assert.equal(l.len, 0);
  assert.equal(l.at, HEAP_BASE);
});

test('a last line with no LF returns the bytes that remain', () => {
  const l = reader('ab').call();
  assert.equal(l.text, 'ab');
  assert.equal(l.at, HEAP_BASE);
});

test('a CR before the LF is kept as a byte of the value', () => {
  const l = reader('a\r\n').call();
  assert.equal(l.text, 'a\r');
  assert.equal(l.len, 2);
});

test('two calls give two values in order, and each LF is consumed', () => {
  const r = reader('x\ny\n');
  const first = r.call();
  const second = r.call();
  assert.equal(first.text, 'x');
  assert.equal(second.text, 'y');
  assert.equal(first.at, HEAP_BASE);
  assert.equal(second.at, HEAP_BASE + 1);
});

test('an empty line between two lines does not end the input', () => {
  const r = reader('\nab\n');
  assert.equal(r.call().len, 0);
  assert.equal(r.call().text, 'ab');
});

test('end of input on the first read traps input', () => {
  const r = reader('');
  assert.equal(exitStatus(() => r.call()), 1);
  assert.equal(r.stderr(), 'trap: input\n');
});

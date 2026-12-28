// Tests for line() (RFC 0128, T8, T9, T11): read_line reads one line of standard input into a text cell at the
// heap top. Each test builds the real module (input, trap, byte reader, integer reader, heap, line), then runs
// read_line in Node over a fake stdin. A fake fd_write records what the trap writes to standard error, and a fake
// proc_exit throws, so a trap ends the call with an exception that carries the status.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder, Op } from '../../../../toolkit/wasm-encoder.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { addTrapRuntime } from './rt-trap.ts';
import { HEAP_BASE, HEAP_LIMIT, addHeapRuntime } from './rt-heap.ts';
import { TEXT_HEADER } from './rt-text.ts';
import {
  addInputRuntime, addByteReader, addReadInt,
} from './rt-input.ts';
import { addLineRuntime } from './rt-line.ts';

const WASI = 'wasi_snapshot_preview1';

class ProcExit extends Error {
  code: number;
  constructor(code: number) {
    super(`proc_exit(${code})`);
    this.code = code;
  }
}

function moduleBytes(): Uint8Array {
  const m = new ModuleBuilder();
  const input = addInputRuntime(m);
  const trap = addTrapRuntime(m);
  const bytes = addByteReader(m, input);
  const ints = addReadInt(m, trap, bytes);
  const heap = addHeapRuntime(m, trap);
  const line = addLineRuntime(m, trap, bytes, heap);
  m.exportFunc('read_byte', bytes.readByte);
  m.exportFunc('read_int', ints.readInt);
  m.exportFunc('read_line', line.readLine);
  // Test-only: sets the bump pointer, so a test can place a line at the heap top or past the heap limit.
  m.exportFunc('set_bump', m.addFunc(['i32'], [], new Op().localGet(0).globalSet(heap.bump)));
  // Test-only: reads the bump pointer, so a test can check where a line leaves it.
  m.exportFunc('get_bump', m.addFunc([], ['i32'], new Op().globalGet(heap.bump)));
  return m.toBytes();
}

interface Reader {
  readLine: () => number;
  readByte: () => number;
  readInt: () => bigint;
  setBump: (at: number) => void;
  bump: () => number;
  // The text at an address, decoded as UTF-8. Its length word is read first.
  textAt: (addr: number) => string;
  byteLength: () => number;
  stderr: () => string;
}

function reader(stdin: number[]): Reader {
  const bytes = moduleBytes();
  const check = validate(bytes, { requireCommand: false });
  assert.ok(check.ok, check.errors.join('; '));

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
        if (host.pos < stdin.length) {
          new Uint8Array(host.memory.buffer)[buf] = stdin[host.pos++];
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
        const text = new TextDecoder().decode(new Uint8Array(host.memory.buffer, buf, len));
        if (fd === 2) host.err += text;
        view.setUint32(nwritten, len, true);
        return 0;
      },
      proc_exit: (code: number): void => {
        throw new ProcExit(code);
      },
    },
  };
  const { exports } = new WebAssembly.Instance(new WebAssembly.Module(bytes), imports);
  const ex = exports as unknown as Record<string, (...a: never[]) => unknown>;
  host.memory = exports.memory as WebAssembly.Memory;
  return {
    readLine: ex.read_line as () => number,
    readByte: ex.read_byte as () => number,
    readInt: ex.read_int as () => bigint,
    setBump: ex.set_bump as (at: number) => void,
    bump: ex.get_bump as () => number,
    textAt(addr) {
      const view = new DataView(host.memory.buffer);
      const len = Number(view.getBigInt64(addr, true));
      return new TextDecoder().decode(new Uint8Array(host.memory.buffer, addr + TEXT_HEADER, len));
    },
    byteLength: () => host.memory.buffer.byteLength,
    stderr: () => host.err,
  };
}

const bytesOf = (s: string) => [...new TextEncoder().encode(s)];

// Asserts that one read_line on this stdin traps input: status 1, and the one trap line.
function trapsInput(r: Reader): void {
  assert.throws(() => r.readLine(), (e: unknown) => e instanceof ProcExit && e.code === 1);
  assert.equal(r.stderr(), 'trap: input\n');
}

test('abc then LF gives abc, and the LF is consumed', () => {
  const r = reader(bytesOf('abc\n'));
  assert.equal(r.textAt(r.readLine()), 'abc');
  assert.equal(r.readByte(), -1);
});

test('ab with no LF gives ab, and the end of input follows', () => {
  const r = reader(bytesOf('ab'));
  assert.equal(r.textAt(r.readLine()), 'ab');
  assert.equal(r.readByte(), -1);
});

test('an empty line gives the empty text (T8)', () => {
  const r = reader([0x0a]);
  const addr = r.readLine();
  assert.equal(r.textAt(addr), '');
  assert.equal(addr, HEAP_BASE);
});

test('CR is data: a CR then LF gives a CR', () => {
  const r = reader(bytesOf('a\r\n'));
  assert.equal(r.textAt(r.readLine()), 'a\r');
  assert.equal(r.readByte(), -1);
});

test('empty input traps input at the first read (T8)', () => {
  trapsInput(reader([]));
});

test('a then LF, then a second call traps input (T8)', () => {
  const r = reader(bytesOf('a\n'));
  assert.equal(r.textAt(r.readLine()), 'a');
  trapsInput(r);
});

test('two lines in a row come in order, each in its own cell', () => {
  const r = reader(bytesOf('ab\ncd\n'));
  const first = r.readLine();
  const second = r.readLine();
  assert.equal(r.textAt(first), 'ab');
  assert.equal(r.textAt(second), 'cd');
  // The first cell is at HEAP_BASE (512) and holds 8 bytes of length word and 2 bytes, so bump is 522. The next
  // cell is aligned up to 8, at 528: the bump pointer was committed after the first read (T11).
  assert.equal(first, HEAP_BASE);
  assert.equal(second, 528);
});

test('input then line returns the rest of the line (T9)', () => {
  const r = reader(bytesOf('3 ab\n'));
  assert.equal(r.readInt(), 3n);
  assert.equal(r.textAt(r.readLine()), ' ab');
});

test('input then line at the LF gives the empty text (T9)', () => {
  const r = reader(bytesOf('3\nxy\n'));
  assert.equal(r.readInt(), 3n);
  assert.equal(r.textAt(r.readLine()), '');
  assert.equal(r.textAt(r.readLine()), 'xy');
});

test('a line that passes the memory end grows the memory (T11)', () => {
  const r = reader(bytesOf('xyz\n'));
  const before = r.byteLength();
  // Put the cell at the last 8 bytes of the memory: its bytes must grow the memory.
  r.setBump(before - 8);
  const addr = r.readLine();
  assert.equal(addr, before - 8);
  assert.ok(r.byteLength() > before, 'memory grew');
  assert.equal(r.textAt(addr), 'xyz');
});

test('a byte past HEAP_LIMIT traps memory (T11)', () => {
  const r = reader(bytesOf('a\n'));
  r.setBump(HEAP_LIMIT - 8);
  assert.throws(() => r.readLine(), (e: unknown) => e instanceof ProcExit && e.code === 1);
  assert.equal(r.stderr(), 'trap: memory\n');
});

test('a trapped line grows no memory past the page that covers HEAP_LIMIT (T11)', () => {
  const r = reader(bytesOf('a\n'));
  r.setBump(HEAP_LIMIT - 8);
  assert.throws(() => r.readLine());
  // The byte at HEAP_LIMIT is refused before any growth, so memory stops at the page that covers HEAP_LIMIT.
  const pageEnd = Math.ceil((HEAP_LIMIT + 1) / 65536) * 65536;
  assert.ok(r.byteLength() <= pageEnd, `memory is ${r.byteLength()}, want at most ${pageEnd}`);
});

test('a line that fits leaves the bump pointer just past its last byte (T11)', () => {
  const r = reader(bytesOf('abc\n'));
  const addr = r.readLine();
  assert.equal(addr, HEAP_BASE);
  assert.equal(r.bump(), HEAP_BASE + TEXT_HEADER + 3);
});

test('an empty line at HEAP_LIMIT - 8 still fits (T11)', () => {
  const r = reader([0x0a]);
  r.setBump(HEAP_LIMIT - 8);
  const addr = r.readLine();
  assert.equal(addr, HEAP_LIMIT - 8);
  assert.equal(r.textAt(addr), '');
});

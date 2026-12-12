// Tests for the byte reader (RFC 0114, I3, I5a, I7). Each test builds the real module, then runs
// read_byte and unread in Node. A fake fd_read serves a fixed stdin one byte per call, and a fake
// proc_exit throws, so any trap fails the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { addTrapRuntime } from './rt-trap.ts';
import { PRINT_RESERVED_END } from './rt-print.ts';
import { addInputRuntime, addByteReader, IN_IOV, NREAD, BYTE, LOOK, INPUT_RESERVED_END } from './rt-input.ts';

const WASI = 'wasi_snapshot_preview1';

function moduleBytes(): Uint8Array {
  const m = new ModuleBuilder();
  const input = addInputRuntime(m);
  addTrapRuntime(m);
  const r = addByteReader(m, input);
  m.exportFunc('read_byte', r.readByte);
  m.exportFunc('unread', r.unread);
  return m.toBytes();
}

interface Stdin {
  bytes: number[];
  // When set, every fd_read returns this errno and writes no nread.
  errno?: number;
}

interface Reader {
  readByte: () => number;
  unread: (b: number) => void;
  // How many fd_read calls have been made.
  freads: () => number;
}

function reader(stdin: Stdin): Reader {
  const bytes = moduleBytes();
  const check = validate(bytes, { requireCommand: false });
  assert.ok(check.ok, check.errors.join('; '));
  assert.ok(check.imports.some((i) => i.module === WASI && i.name === 'fd_read'));

  const host = { memory: undefined as unknown as WebAssembly.Memory, pos: 0, calls: 0 };
  const imports = {
    [WASI]: {
      fd_read: (fd: number, iovs: number, iovsLen: number, nread: number): number => {
        host.calls++;
        assert.equal(fd, 0);
        assert.equal(iovsLen, 1);
        if (stdin.errno) return stdin.errno;
        const view = new DataView(host.memory.buffer);
        const buf = view.getUint32(iovs, true);
        assert.equal(view.getUint32(iovs + 4, true), 1, 'one byte per call');
        let n = 0;
        if (host.pos < stdin.bytes.length) {
          new Uint8Array(host.memory.buffer)[buf] = stdin.bytes[host.pos++];
          n = 1;
        }
        view.setUint32(nread, n, true);
        return 0;
      },
      fd_write: (): number => 0,
      proc_exit: (code: number): void => {
        throw new Error(`unexpected proc_exit(${code})`);
      },
    },
  };
  const { exports } = new WebAssembly.Instance(new WebAssembly.Module(bytes), imports);
  host.memory = exports.memory as WebAssembly.Memory;
  return {
    readByte: exports.read_byte as () => number,
    unread: exports.unread as (b: number) => void,
    freads: () => host.calls,
  };
}

test('the layout regions are disjoint and start above the print runtime', () => {
  assert.ok(IN_IOV >= PRINT_RESERVED_END);
  assert.ok(IN_IOV + 8 <= NREAD);
  assert.ok(NREAD + 4 <= BYTE);
  assert.ok(BYTE + 1 <= LOOK);
  assert.ok(LOOK + 4 <= INPUT_RESERVED_END);
});

test('end of input gives -1, and each call makes one read', () => {
  const r = reader({ bytes: [] });
  assert.equal(r.readByte(), -1);
  assert.equal(r.readByte(), -1);
  assert.equal(r.freads(), 2);
});

test('an errno of 8 gives -1', () => {
  const r = reader({ bytes: [0x41], errno: 8 });
  assert.equal(r.readByte(), -1);
  assert.equal(r.freads(), 1);
});

test('bytes come back in order, and a byte read is not seen again', () => {
  const r = reader({ bytes: [0x41, 0x42] });
  assert.equal(r.readByte(), 0x41);
  assert.equal(r.readByte(), 0x42);
  assert.equal(r.readByte(), -1);
  assert.equal(r.freads(), 3);
});

test('a pushed byte comes back before the next byte, with no read', () => {
  const r = reader({ bytes: [0x32] });
  r.unread(0x2d);
  assert.equal(r.readByte(), 0x2d);
  assert.equal(r.freads(), 0);
  assert.equal(r.readByte(), 0x32);
  assert.equal(r.freads(), 1);
});

test('the digit-then-minus case: 1 is read, - is read and pushed back, then - and 2 come in order', () => {
  // The first call reads 1, then reads - as the terminator and pushes it back (I3c).
  const r = reader({ bytes: [0x31, 0x2d, 0x32] });
  assert.equal(r.readByte(), 0x31);
  assert.equal(r.readByte(), 0x2d);
  r.unread(0x2d);
  // The second call reads - from the cell, with no fd_read, then 2 from stdin.
  const reads = r.freads();
  assert.equal(r.readByte(), 0x2d);
  assert.equal(r.freads(), reads);
  assert.equal(r.readByte(), 0x32);
  assert.equal(r.readByte(), -1);
});

test('byte values 0 and 255 push back and return unchanged', () => {
  const r = reader({ bytes: [] });
  r.unread(0);
  assert.equal(r.readByte(), 0);
  r.unread(255);
  assert.equal(r.readByte(), 255);
  assert.equal(r.readByte(), -1);
});

test('after a pushed byte is returned, the cell is empty again', () => {
  const r = reader({ bytes: [0x41] });
  r.unread(0x30);
  assert.equal(r.readByte(), 0x30);
  assert.equal(r.readByte(), 0x41);
});

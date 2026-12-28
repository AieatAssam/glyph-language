// Tests for the byte reader (RFC 0114, I3, I5a, I7), the integer reader (I3, I4, I5), read_more
// (RFC 0129, M3 to M6) and getc (RFC 0133, G1, G4). Each test builds the real module, then runs read_byte,
// unread, read_int, read_more and getc in Node. A fake fd_read serves a fixed stdin one byte per call. A fake
// fd_write records what the trap writes to standard error. A fake proc_exit throws, so a trap ends the call
// with an exception that carries the status.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { addTrapRuntime } from './rt-trap.ts';
import { PRINT_RESERVED_END } from './rt-print.ts';
import { TRAP_KINDS } from './types.ts';
import {
  addInputRuntime, addByteReader, addGetc, addReadInt, addReadMore, IN_IOV, NREAD, BYTE, LOOK, INPUT_RESERVED_END,
} from './rt-input.ts';

const WASI = 'wasi_snapshot_preview1';

// The exception a fake proc_exit throws. The status is kept on the object.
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
  const r = addByteReader(m, input);
  const ints = addReadInt(m, trap, r);
  const more = addReadMore(m, r);
  const getc = addGetc(m, r);
  m.exportFunc('read_byte', r.readByte);
  m.exportFunc('unread', r.unread);
  m.exportFunc('read_int', ints.readInt);
  m.exportFunc('read_more', more.readMore);
  m.exportFunc('getc', getc.getc);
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
  // Returns the value read, as a BigInt because the result is an i64.
  readInt: () => bigint;
  // Returns 1 when input has an unread byte other than a separator, else 0.
  readMore: () => number;
  // Returns getc(): the next byte as a BigInt (the result is an i64), or -1 at end.
  getc: () => bigint;
  // How many fd_read calls have been made.
  freads: () => number;
  // Everything written to standard error so far.
  stderr: () => string;
}

function reader(stdin: Stdin): Reader {
  const bytes = moduleBytes();
  const check = validate(bytes, { requireCommand: false });
  assert.ok(check.ok, check.errors.join('; '));
  assert.ok(check.imports.some((i) => i.module === WASI && i.name === 'fd_read'));

  const host = { memory: undefined as unknown as WebAssembly.Memory, pos: 0, calls: 0, err: '' };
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
  host.memory = exports.memory as WebAssembly.Memory;
  return {
    readByte: exports.read_byte as () => number,
    unread: exports.unread as (b: number) => void,
    readInt: exports.read_int as () => bigint,
    readMore: exports.read_more as () => number,
    getc: exports.getc as () => bigint,
    freads: () => host.calls,
    stderr: () => host.err,
  };
}

// Reads `calls` integers from stdin, in order.
function intsOf(stdin: string, calls = 1): bigint[] {
  const r = reader({ bytes: [...new TextEncoder().encode(stdin)] });
  return Array.from({ length: calls }, () => r.readInt());
}

// Asserts that one read_int on this stdin traps input: status 1, and the one trap line.
function trapsInput(stdin: string): void {
  const r = reader({ bytes: [...new TextEncoder().encode(stdin)] });
  assert.throws(() => r.readInt(), (e: unknown) => e instanceof ProcExit && e.code === 1);
  assert.equal(r.stderr(), 'trap: input\n');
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

test('getc: end of input gives -1 as an i64, each call makes one read, and it never traps', () => {
  const r = reader({ bytes: [] });
  assert.equal(r.getc(), -1n);
  assert.equal(r.getc(), -1n);
  assert.equal(r.freads(), 2);
  assert.equal(r.stderr(), '');
});

test('getc: returns each byte as 0 to 255, skipping nothing (RFC 0133 G1)', () => {
  const r = reader({ bytes: [0x20, 0x09, 0x0a, 0xff] });
  assert.deepEqual([r.getc(), r.getc(), r.getc(), r.getc()], [0x20n, 0x09n, 0x0an, 255n]);
  assert.equal(r.getc(), -1n);
});

test('getc: a byte pushed back by read_int is returned first, with no read (RFC 0133 G4)', () => {
  const r = reader({ bytes: [0x31, 0x20] });
  assert.equal(r.readInt(), 1n);
  assert.equal(r.getc(), 0x20n);
  assert.equal(r.getc(), -1n);
});

test('the trap kind input is at index 4 of TRAP_KINDS', () => {
  assert.equal(TRAP_KINDS.indexOf('input'), 4);
});

test('separators: space, tab, CR and LF are skipped before a value', () => {
  assert.deepEqual(intsOf(' \t\r\n42'), [42n]);
  assert.deepEqual(intsOf('\n\n 1\t2\r\n', 2), [1n, 2n]);
});

test('sign: a leading minus gives a negative value, and a value ends at the next non-digit', () => {
  assert.deepEqual(intsOf('-7'), [-7n]);
  assert.deepEqual(intsOf('-0'), [0n]);
  assert.deepEqual(intsOf('12x'), [12n]);
});

test('leading zeros are allowed, with or without a sign', () => {
  assert.deepEqual(intsOf('007'), [7n]);
  assert.deepEqual(intsOf('000'), [0n]);
  assert.deepEqual(intsOf('-007'), [-7n]);
  assert.deepEqual(intsOf('00000000000000000000009'), [9n]);
});

test('min: -9223372036854775808 is read', () => {
  assert.deepEqual(intsOf('-9223372036854775808'), [-9223372036854775808n]);
});

test('max: 9223372036854775807 is read', () => {
  assert.deepEqual(intsOf('9223372036854775807'), [9223372036854775807n]);
});

test('-9223372036854775809 traps input (below the minimum)', () => {
  trapsInput('-9223372036854775809\n');
});

test('9223372036854775808 traps input (above the maximum)', () => {
  trapsInput('9223372036854775808\n');
});

test('a value with too many digits traps input before it wraps', () => {
  trapsInput('-92233720368547758080\n');
  trapsInput('92233720368547758080\n');
});

test('a minus then LF traps input', () => {
  trapsInput('-\n');
});

test('a minus then EOF traps input', () => {
  trapsInput('-');
});

test('x traps input', () => {
  trapsInput('x\n');
});

test('only spaces then EOF traps input', () => {
  trapsInput('   ');
});

test('empty input traps input', () => {
  trapsInput('');
});

test('1-2 gives 1, then -2, across two calls', () => {
  assert.deepEqual(intsOf('1-2', 2), [1n, -2n]);
});

test('read_more: empty input gives 0, and a second call at end also gives 0', () => {
  const r = reader({ bytes: [] });
  assert.equal(r.readMore(), 0);
  assert.equal(r.readMore(), 0);
});

test('read_more: space, tab, CR and LF only gives 0, and nothing is left to read', () => {
  const r = reader({ bytes: [0x20, 0x09, 0x0d, 0x0a] });
  assert.equal(r.readMore(), 0);
  assert.equal(r.readByte(), -1);
});

test('read_more: x then LF gives 1, and x is not consumed', () => {
  const r = reader({ bytes: [0x78, 0x0a] });
  assert.equal(r.readMore(), 1);
  assert.equal(r.readByte(), 0x78);
  assert.equal(r.readByte(), 0x0a);
});

test('read_more: a byte pushed back is found by the call and is still there after it', () => {
  const r = reader({ bytes: [] });
  r.unread(0x78);
  assert.equal(r.readMore(), 1);
  const reads = r.freads();
  assert.equal(r.readByte(), 0x78);
  assert.equal(r.freads(), reads);
  assert.equal(r.readByte(), -1);
});

test('read_more: a call after a space skips it and does not consume a later byte', () => {
  const r = reader({ bytes: [0x20, 0x78] });
  assert.equal(r.readMore(), 1);
  assert.equal(r.readByte(), 0x78);
});

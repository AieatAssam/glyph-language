// Standard input (RFC 0114, RFC 0129, RFC 0133). Adds read_byte and unread over standard input (fd 0), read_int,
// which reads one decimal integer from them, read_more, the end-of-input test, and getc, the next byte.
//   read_byte(): i32   returns the next byte 0..255, or -1 at end of input or on any non-zero errno
//   unread(b: i32)     pushes back one byte, so the next read_byte returns it before reading on
//   read_int(): i64    skips 0x20, 0x09, 0x0D and 0x0A, reads an optional -, then one or more digits,
//                      and traps input (kind 4 of TRAP_KINDS) when no integer can be read (I3, I5)
//   read_more(): i32   skips 0x20, 0x09, 0x0D and 0x0A; returns 0 at end of input, else pushes the
//                      byte back and returns 1. Never traps (RFC 0129 M3 to M6)
//   getc(): i64        returns the next byte 0..255, or -1 at end, and skips nothing. Never traps (RFC 0133 G1, G4)
//
// Memory layout, fixed here. These cells are above PRINT_RESERVED_END (rt-print uses 256 .. 305):
//   320 .. 327   iovec for fd_read (pointer, then length: one byte per call)
//   328 .. 331   nread, the fd_read result word
//   332          the one-byte buffer that fd_read fills
//   336 .. 339   lookahead cell: 0 when empty, else the pushed byte plus 1
// INPUT_RESERVED_END (340) is the first free byte. In a program that calls input, anything the
// compiler places in memory must start at or above it. read_int and read_more use no memory of their own.
//
// Import order. ModuleBuilder takes every import before any local function, and addTrapRuntime adds
// a local function (trap) after its own imports. So the import comes first and the functions second:
//   addInputRuntime(m)  before addTrapRuntime (imports fd_read only)
//   addTrapRuntime(m)   (imports fd_write and proc_exit, sets and exports the memory)
//   addByteReader(m)    after it (adds read_byte and unread)
//   addReadInt(m)       after addByteReader (adds read_int, which calls read_byte, unread and trap)
//   addReadMore(m)      after addReadInt (adds read_more, which calls read_byte and unread)
//   addGetc(m)          after addByteReader (adds getc, which calls read_byte)
//
// ponytail: unread holds one byte. A second unread before a read overwrites the first. read_int
// pushes back at most one byte per call, and read_more pushes back the one byte it read, so this is
// not reachable from a program. Upgrade path: a stack of pushed bytes.
import { Op, type ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { INT_MIN, TRAP_KINDS } from './types.ts';
import type { TrapRuntime } from './rt-trap.ts';

const WASI = 'wasi_snapshot_preview1';
const STDIN = 0;
const INPUT = TRAP_KINDS.indexOf('input');
// INT_MIN / 10 truncated toward zero. An accumulator below it cannot take another digit.
const LIMIT = INT_MIN / 10n;

export const IN_IOV = 320;
export const NREAD = 328;
export const BYTE = 332;
export const LOOK = 336;
export const INPUT_RESERVED_END = 340;

export interface InputImports {
  // Function index of the imported fd_read.
  fdRead: number;
}

export interface ByteReader {
  // Function index of read_byte(): i32.
  readByte: number;
  // Function index of unread(b: i32).
  unread: number;
}

export interface IntReader {
  // Function index of read_int(): i64.
  readInt: number;
}

export interface MoreReader {
  // Function index of read_more(): i32.
  readMore: number;
}

export interface GetcReader {
  // Function index of getc(): i64.
  getc: number;
}

// Imports fd_read. Call before addTrapRuntime and before any local function.
export function addInputRuntime(m: ModuleBuilder): InputImports {
  const fdRead = m.importFunc(WASI, 'fd_read', ['i32', 'i32', 'i32', 'i32'], ['i32']);
  return { fdRead };
}

// Adds read_byte and unread. Call after addTrapRuntime, which sets the memory they use.
export function addByteReader(m: ModuleBuilder, input: InputImports): ByteReader {
  // Local 0 = the lookahead cell's value, read once.
  const readByte = m.addFunc([], ['i32'], new Op()
    // a pushed byte comes back first, with no read: clear the cell and return cell - 1
    .i32Const(LOOK).i32Load().localTee(0).if_()
      .i32Const(LOOK).i32Const(0).i32Store()
      .localGet(0).i32Const(1).i32Sub().return_()
    .end()
    // one read of one byte into BYTE, through the iovec at IN_IOV
    .i32Const(IN_IOV).i32Const(BYTE).i32Store()
    .i32Const(IN_IOV + 4).i32Const(1).i32Store()
    .i32Const(STDIN).i32Const(IN_IOV).i32Const(1).i32Const(NREAD).call(input.fdRead)
    // a non-zero errno is treated as end of input
    .if_().i32Const(-1).return_().end()
    // nread 0 is end of input
    .i32Const(NREAD).i32Load().i32Eqz().if_().i32Const(-1).return_().end()
    .i32Const(BYTE).i32Load8U(), ['i32']);

  // Stores b + 1, so that 0 means empty and byte 0 can be pushed back too.
  const unread = m.addFunc(['i32'], [], new Op()
    .i32Const(LOOK).localGet(0).i32Const(1).i32Add().i32Store());

  return { readByte, unread };
}

// Adds read_int. Call after addByteReader and addTrapRuntime. Locals: 0 = the byte last read, 1 = neg
// (1 when a - was read), 2 = acc, the value so far as a negative number, 3 = the digit, 4 = acc * 10.
export function addReadInt(m: ModuleBuilder, rt: TrapRuntime, bytes: ByteReader): IntReader {
  // A digit is a byte 0x30 to 0x39: (b - 48) as an unsigned number is at most 9. This also rejects -1.
  const readInt = m.addFunc([], ['i64'], new Op()
    // skip 0x20, 0x09, 0x0D and 0x0A (I3a). End of input here traps (I5a).
    .loop()
      .call(bytes.readByte).localSet(0)
      .localGet(0).i32Const(-1).i32Eq().if_().i32Const(INPUT).call(rt.trap).end()
      .localGet(0).i32Const(0x20).i32Eq()
      .localGet(0).i32Const(0x09).i32Eq().i32Or()
      .localGet(0).i32Const(0x0d).i32Eq().i32Or()
      .localGet(0).i32Const(0x0a).i32Eq().i32Or()
      .brIf(0)
    .end()
    // an optional - (I3b)
    .localGet(0).i32Const(0x2d).i32Eq().localSet(1)
    .localGet(1).if_().call(bytes.readByte).localSet(0).end()
    // the first byte must be a digit, after a - or not (I5b, I5c)
    .localGet(0).i32Const(48).i32Sub().i32Const(9).i32GtU()
    .if_().i32Const(INPUT).call(rt.trap).end()
    // digits (I3c). acc = acc * 10 - digit. Overflow is checked before each step, so no wrapped value
    // is kept: trap when acc < LIMIT (acc * 10 would pass MIN), and when acc * 10 < MIN + digit.
    // Leading zeros keep acc at 0.
    .loop()
      .localGet(0).i32Const(48).i32Sub().localSet(3)
      .localGet(2).i64Const(LIMIT).i64LtS().if_().i32Const(INPUT).call(rt.trap).end()
      .localGet(2).i64Const(10).i64Mul().localSet(4)
      .localGet(4).i64Const(INT_MIN).localGet(3).i64ExtendI32U().i64Add().i64LtS()
      .if_().i32Const(INPUT).call(rt.trap).end()
      .localGet(4).localGet(3).i64ExtendI32U().i64Sub().localSet(2)
      .call(bytes.readByte).localSet(0)
      .localGet(0).i32Const(48).i32Sub().i32Const(9).i32LeU().brIf(0)
    .end()
    // the byte after the digits is not consumed (I3c): push it back
    .localGet(0).call(bytes.unread)
    // a positive value must fit: acc = MIN would mean +9223372036854775808 (I3d, I5d). Then negate.
    .localGet(1).i32Eqz().if_()
      .localGet(2).i64Const(INT_MIN).i64Eq().if_().i32Const(INPUT).call(rt.trap).end()
      .i64Const(0).localGet(2).i64Sub().localSet(2)
    .end()
    .localGet(2), ['i32', 'i32', 'i64', 'i32', 'i64']);

  return { readInt };
}

// Adds read_more (RFC 0129 M3 to M6). Call after addReadInt. Local 0 = the byte last read.
// It reads one byte; at end of input it returns 0. A separator (0x20, 0x09, 0x0D, 0x0A) is skipped
// and the next byte is read. Any other byte is pushed back with unread, so the next read sees it,
// and the call returns 1. A byte that read_int would reject still gives 1 (M4).
export function addReadMore(m: ModuleBuilder, bytes: ByteReader): MoreReader {
  const readMore = m.addFunc([], ['i32'], new Op()
    .loop()
      .call(bytes.readByte).localSet(0)
      // end of input: false (M3b). Later calls read end again, so they are false too (M5).
      .localGet(0).i32Const(-1).i32Eq().if_().i32Const(0).return_().end()
      .localGet(0).i32Const(0x20).i32Eq()
      .localGet(0).i32Const(0x09).i32Eq().i32Or()
      .localGet(0).i32Const(0x0d).i32Eq().i32Or()
      .localGet(0).i32Const(0x0a).i32Eq().i32Or()
      .brIf(0)
    .end()
    // a byte that is not a separator is found: push it back, so it is not consumed (M3c)
    .localGet(0).call(bytes.unread)
    .i32Const(1), ['i32']);

  return { readMore };
}

// Adds getc (RFC 0133 G1, G4, G6). Call after addByteReader. It is one read_byte, so it takes the next byte
// from the same position as input, more and line, and skips nothing. The byte, 0 to 255, or -1 at end, is
// widened to an i64 because getc's type is Int. It never traps.
export function addGetc(m: ModuleBuilder, bytes: ByteReader): GetcReader {
  const getc = m.addFunc([], ['i64'], new Op()
    .call(bytes.readByte).i64ExtendI32S());
  return { getc };
}

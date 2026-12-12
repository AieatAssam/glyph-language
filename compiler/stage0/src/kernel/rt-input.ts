// Byte reader (RFC 0114, I3, I5a, I7). Adds read_byte and unread over standard input (fd 0).
//   read_byte(): i32   returns the next byte 0..255, or -1 at end of input or on any non-zero errno
//   unread(b: i32)     pushes back one byte, so the next read_byte returns it before reading on
//
// Memory layout, fixed here. These cells are above PRINT_RESERVED_END (rt-print uses 256 .. 305):
//   320 .. 327   iovec for fd_read (pointer, then length: one byte per call)
//   328 .. 331   nread, the fd_read result word
//   332          the one-byte buffer that fd_read fills
//   336 .. 339   lookahead cell: 0 when empty, else the pushed byte plus 1
// INPUT_RESERVED_END (340) is the first free byte. In a program that calls input, anything the
// compiler places in memory must start at or above it.
//
// Import order. ModuleBuilder takes every import before any local function, and addTrapRuntime adds
// a local function (trap) after its own imports. So the import comes first and the functions second:
//   addInputRuntime(m)  before addTrapRuntime (imports fd_read only)
//   addTrapRuntime(m)   (imports fd_write and proc_exit, sets and exports the memory)
//   addByteReader(m)    after it (adds read_byte and unread)
//
// ponytail: unread holds one byte. A second unread before a read overwrites the first. The compiler
// pushes back at most one byte per read_int, so this is not reachable from a program. Upgrade path:
// a stack of pushed bytes.
import { Op, type ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';

const WASI = 'wasi_snapshot_preview1';
const STDIN = 0;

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

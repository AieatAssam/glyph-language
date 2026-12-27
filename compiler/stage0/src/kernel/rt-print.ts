// Print runtime (RFC 0020, P2 and P3; RFC 0130 P3). addPrintRuntime adds two functions:
//   print_int(v: i64)               writes v in decimal, a leading "-" if negative, no leading zeros, then LF
//   print_text(ptr: i32, len: i32)  writes len bytes at ptr unchanged, then LF
// addPrintListRuntime adds the functions a print list needs (RFC 0130 P3):
//   put_int_back(v: i64, end: i32) -> i32  writes v in decimal so that its last byte is before end; returns
//                                          the address of its first byte
//   print_line(start: i32)                 writes the bytes from start through the LF, in one fd_write
//   print_bytes(ptr: i32, len: i32)        writes len bytes at ptr, with no LF, in one fd_write
//   print_digits(v: i64)                   writes v in decimal, with no LF
//   print_lf()                             writes one LF
// Both kinds write to standard output (fd 1) through fd_write, and each returns only after its writes
// finish, so each print finishes before the next statement runs. print_int makes one fd_write call;
// print_text makes two, one for the bytes and one for the LF; print_line makes one.
//
// A print list of Ints evaluates every item before it writes anything, so a trap leaves nothing written. Its items
// are then formatted into one line from the LF backwards, and the line is written once. A list with a Text item
// writes its items in turn, each with print_bytes or print_digits, then one LF; every item is evaluated first, so
// a trap still leaves nothing written.
//
// Memory layout, fixed here. Anything the compiler places in memory must start at or above
// PRINT_RESERVED_END (rt-trap uses 0 .. TRAP_LINES_END - 1, and its fd_write result word NWRITTEN is 64 .. 67):
//   256 .. 287   digit buffer for print_int, written from the end backwards
//   288 .. 295   iovec for fd_write (pointer, then length: one entry per call)
//   304          the LF byte, for print_text
// A print list uses other cells, PRINT_LIST_IOV and the line from PRINT_LINE_START to PRINT_LINE_LF. Its cells
// overlap the ones above, which is safe: no print keeps a value in them after its write, and each print
// finishes before the next statement starts. print_bytes and print_digits use the iovec at 288, not PRINT_LIST_IOV,
// because PRINT_LIST_IOV may lie in the digit buffer that print_digits is still reading.
// Every fd_write call here writes its result count to NWRITTEN, the word rt-trap lays out, so the
// word is shared by constant, not copied.
//
// ponytail: a print list of Ints holds at most PRINT_LIST_MAX items, because its whole line must be in the buffer
// before the one write (RFC 0130 P3). The codegen refuses a longer list of Ints. A list with a Text item has no
// such limit. Each Int is at most 20 bytes with its sign. Upgrade path: size the buffer from the item count, or
// place it on the heap.
//
// ponytail: fd_write may write fewer bytes than asked for. No function here retries a short write.
// Upgrade path: loop on nwritten until every iovec byte is written.
import { Op, type ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { NWRITTEN, TRAP_LINES_END, type TrapRuntime } from './rt-trap.ts';

const DIGITS = 256;
const DIGITS_END = 288;
const IOV = 288;
const LF = 304;
const STDOUT = 1;

// First memory address the compiler may use for its own data.
export const PRINT_RESERVED_END = 320;

// The print list's cells: an iovec of 8 bytes right above the trap lines, then the line. The LF is its last byte.
// The iovec is 4-byte aligned (RFC 0124 added byte-range, which leaves TRAP_LINES_END at 213, not a multiple of 4).
export const PRINT_LIST_IOV = Math.ceil(TRAP_LINES_END / 4) * 4;
export const PRINT_LINE_START = PRINT_LIST_IOV + 8;
export const PRINT_LINE_LF = PRINT_RESERVED_END - 1;

// The longest Int in decimal is 20 bytes, sign included. The line before its LF holds this many items.
export const PRINT_LIST_MAX = Math.floor((PRINT_LINE_LF - PRINT_LINE_START) / 20);

export interface PrintRuntime {
  // Function index of print_int(v: i64).
  printInt: number;
  // Function index of print_text(ptr: i32, len: i32).
  printText: number;
}

export interface PrintListRuntime {
  // Function index of put_int_back(v: i64, end: i32) -> i32.
  putIntBack: number;
  // Function index of print_line(start: i32).
  printLine: number;
  // Function index of print_bytes(ptr: i32, len: i32).
  printBytes: number;
  // Function index of print_digits(v: i64).
  printDigits: number;
  // Function index of print_lf().
  printLf: number;
}

// Call once per module, after addTrapRuntime (which imports fd_write) and before any user function.
export function addPrintRuntime(m: ModuleBuilder, rt: TrapRuntime): PrintRuntime {
  const fdWrite = rt.fdWrite;

  // Locals: 0 = v (taken as the running quotient), 1 = pos, 2 = neg (0 or 1), 3 = remainder.
  const printInt = m.addFunc(['i64'], [], new Op()
    // neg = v < 0
    .localGet(0).i64Const(0).i64LtS().localSet(2)
    // the LF is the last byte; pos starts on it, and each digit is written before pos moves back
    .i32Const(DIGITS_END - 1).i32Const(10).i32Store8()
    .i32Const(DIGITS_END - 1).localSet(1)
    .loop()
      // pos -= 1
      .localGet(1).i32Const(1).i32Sub().localSet(1)
      // r = v % 10, which has the sign of v, and the wrap is exact because |r| <= 9
      .localGet(0).i64Const(10).i64RemS().i32WrapI64().localSet(3)
      // digit = neg ? -r : r, so the digit is never negative
      .localGet(1)
      .i32Const(0).localGet(3).i32Sub()
      .localGet(3)
      .localGet(2)
      .select()
      .i32Const(48).i32Add()
      .i32Store8()
      // v = v / 10, which truncates toward zero, so a negative v reaches 0 too
      .localGet(0).i64Const(10).i64DivS().localSet(0)
      // repeat while v != 0
      .localGet(0).i64Const(0).i64Ne().brIf(0)
    .end()
    // a negative value gets its sign in front of the digits
    .localGet(2).if_()
      .localGet(1).i32Const(1).i32Sub().localSet(1)
      .localGet(1).i32Const(45).i32Store8()
    .end()
    // one iovec: the bytes from pos to the end of the buffer
    .i32Const(IOV).localGet(1).i32Store()
    .i32Const(IOV + 4).i32Const(DIGITS_END).localGet(1).i32Sub().i32Store()
    .i32Const(STDOUT).i32Const(IOV).i32Const(1).i32Const(NWRITTEN).call(fdWrite).drop(),
    ['i32', 'i32', 'i32']);

  // Two fd_write calls, one iovec each: the Text bytes, then the LF byte. A single call with two
  // iovecs lost the LF when the Text was not empty under node:wasi, so each call takes one iovec.
  const printText = m.addFunc(['i32', 'i32'], [], new Op()
    .i32Const(LF).i32Const(10).i32Store8()
    .i32Const(IOV).localGet(0).i32Store()
    .i32Const(IOV + 4).localGet(1).i32Store()
    .i32Const(STDOUT).i32Const(IOV).i32Const(1).i32Const(NWRITTEN).call(fdWrite).drop()
    .i32Const(IOV).i32Const(LF).i32Store()
    .i32Const(IOV + 4).i32Const(1).i32Store()
    .i32Const(STDOUT).i32Const(IOV).i32Const(1).i32Const(NWRITTEN).call(fdWrite).drop());

  return { printInt, printText };
}

// The helpers of a print list (RFC 0130 P3). They are added only when the program has a comma, after
// addPrintRuntime, so a program with no comma keeps its bytes (RFC 0129 Conflicts 3 and 4).
// put_int_back writes the digits as print_int does, but into the line and with no LF of its own.
export function addPrintListRuntime(m: ModuleBuilder, rt: TrapRuntime): PrintListRuntime {
  const fdWrite = rt.fdWrite;

  // Params: 0 = v (taken as the running quotient), 1 = end. Locals: 2 = pos, 3 = neg (0 or 1), 4 = remainder.
  const putIntBack = m.addFunc(['i64', 'i32'], ['i32'], new Op()
    // neg = v < 0
    .localGet(0).i64Const(0).i64LtS().localSet(3)
    // pos starts at end, and each digit is written before pos moves back
    .localGet(1).localSet(2)
    .loop()
      // pos -= 1
      .localGet(2).i32Const(1).i32Sub().localSet(2)
      // r = v % 10, which has the sign of v, and the wrap is exact because |r| <= 9
      .localGet(0).i64Const(10).i64RemS().i32WrapI64().localSet(4)
      // digit = neg ? -r : r, so the digit is never negative
      .localGet(2)
      .i32Const(0).localGet(4).i32Sub()
      .localGet(4)
      .localGet(3)
      .select()
      .i32Const(48).i32Add()
      .i32Store8()
      // v = v / 10, which truncates toward zero, so a negative v reaches 0 too
      .localGet(0).i64Const(10).i64DivS().localSet(0)
      // repeat while v != 0
      .localGet(0).i64Const(0).i64Ne().brIf(0)
    .end()
    // a negative value gets its sign in front of the digits
    .localGet(3).if_()
      .localGet(2).i32Const(1).i32Sub().localSet(2)
      .localGet(2).i32Const(45).i32Store8()
    .end()
    .localGet(2),
    ['i32', 'i32', 'i32']);

  // print_line(start): the LF goes in the line's last byte, then one iovec from start through the LF.
  const printLine = m.addFunc(['i32'], [], new Op()
    .i32Const(PRINT_LINE_LF).i32Const(10).i32Store8()
    .i32Const(PRINT_LIST_IOV).localGet(0).i32Store()
    .i32Const(PRINT_LIST_IOV + 4).i32Const(PRINT_LINE_LF + 1).localGet(0).i32Sub().i32Store()
    .i32Const(STDOUT).i32Const(PRINT_LIST_IOV).i32Const(1).i32Const(NWRITTEN).call(fdWrite).drop());

  // print_bytes(ptr, len): one iovec at IOV, which is above the digit buffer, so print_digits can call it.
  const printBytes = m.addFunc(['i32', 'i32'], [], new Op()
    .i32Const(IOV).localGet(0).i32Store()
    .i32Const(IOV + 4).localGet(1).i32Store()
    .i32Const(STDOUT).i32Const(IOV).i32Const(1).i32Const(NWRITTEN).call(fdWrite).drop());

  // print_digits(v): the digits of v end at DIGITS_END, then they are written. Local 1 = pos.
  const printDigits = m.addFunc(['i64'], [], new Op()
    .localGet(0).i32Const(DIGITS_END).call(putIntBack).localSet(1)
    .localGet(1).i32Const(DIGITS_END).localGet(1).i32Sub().call(printBytes),
    ['i32']);

  // print_lf(): one LF byte, written on its own.
  const printLf = m.addFunc([], [], new Op()
    .i32Const(LF).i32Const(10).i32Store8()
    .i32Const(LF).i32Const(1).call(printBytes));

  return { putIntBack, printLine, printBytes, printDigits, printLf };
}

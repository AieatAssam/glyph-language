// Text runtime (RFC 0128, T4, T5 for ==, T7). A Text value is the i32 address of a cell: an 8-byte length
// word, an i64 holding the byte count, then the bytes. The cell is 8-byte aligned. Literal cells are static
// data (codegen); line() cells come from alloc (rt-heap.ts). This module adds three functions:
//   text_eq(a: i32, b: i32): i32   1 when the two cells have the same length and bytes, else 0
//   text_at(t: i32, i: i64): i64   the byte at index i as an Int; traps index when i is not in 0..len-1
//   text_len(t: i32): i64          the byte count
// Call it after addTrapRuntime, because text_at calls the trap function. It imports nothing.
//
// ponytail: text_eq compares one byte per step. Upgrade path: compare 8 bytes at a time when a finding needs
// speed.
import { Op, type ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { TRAP_KINDS } from './types.ts';
import type { TrapRuntime } from './rt-trap.ts';

// Bytes before the first byte of a text cell: the length word.
export const TEXT_HEADER = 8;

export interface TextRuntime {
  // Function index of text_eq(a: i32, b: i32): i32.
  eq: number;
  // Function index of text_at(t: i32, i: i64): i64.
  at: number;
  // Function index of text_len(t: i32): i64.
  len: number;
}

export function addTextRuntime(m: ModuleBuilder, rt: TrapRuntime): TextRuntime {
  // The index trap kind. A trap call does not return, so the code after it is not reached.
  const indexKind = TRAP_KINDS.indexOf('index');

  const len = m.addFunc(['i32'], ['i64'], new Op().localGet(0).i64Load(0));

  // The index is trapped when it is not below len, compared unsigned. A negative index is a huge unsigned
  // value, so it traps too, and the wrap to i32 below is safe because the index is below len.
  const at = m.addFunc(['i32', 'i64'], ['i64'], new Op()
    .localGet(1).localGet(0).i64Load(0).i64GeU().if_()
    .i32Const(indexKind).call(rt.trap).end()
    .localGet(0).localGet(1).i32WrapI64().i32Add().i32Load8U(TEXT_HEADER).i64ExtendI32U());

  // Locals: 2 = byte count of a, 3 = next index to compare.
  const eq = m.addFunc(['i32', 'i32'], ['i32'], new Op()
    // lengths differ: not equal
    .localGet(0).i64Load(0).localGet(1).i64Load(0).i64Ne().if_().i32Const(0).return_().end()
    .localGet(0).i64Load(0).i32WrapI64().localSet(2)
    .loop()
    // every byte matched
    .localGet(3).localGet(2).i32GeU().if_().i32Const(1).return_().end()
    // a[k] differs from b[k]
    .localGet(0).localGet(3).i32Add().i32Load8U(TEXT_HEADER)
    .localGet(1).localGet(3).i32Add().i32Load8U(TEXT_HEADER)
    .i32Ne().if_().i32Const(0).return_().end()
    .localGet(3).i32Const(1).i32Add().localSet(3)
    .br(0)
    .end()
    // not reached: the loop always returns
    .i32Const(1),
    ['i32', 'i32']);

  return { eq, at, len };
}

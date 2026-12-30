// line() runtime (RFC 0128, T8, T9, T11). read_line(): i32 reads one line of standard input and returns the address
// of a text cell (rt-text.ts layout: an i64 byte count, then the bytes). The cell starts at the heap top, aligned
// to 8, and the bump pointer is committed after the read (T11). Bytes are read with the shared byte reader, so
// input() and line() read one stream (T9).
//   read_line(): i32   reads bytes up to, not including, LF, then consumes the LF. A CR is data. A last line with
//                      no LF returns the bytes read. End of input before any byte traps input (T8).
//
// The cell is made valid one byte at a time with heap.reserve, so a line that passes the memory end grows the
// memory, and a line that passes HEAP_LIMIT traps memory (T11). Call addLineRuntime after addHeapRuntime and
// addByteReader, and after addTrapRuntime, because the trap calls go through it.
//
// ponytail: read_line writes each byte through reserve and so checks the memory once per byte. Upgrade path: reserve
// the whole cell once the line is read, or reserve in chunks, when a finding needs a long line read fast.
import { Op, type ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { TRAP_KINDS } from './types.ts';
import type { TrapRuntime } from './rt-trap.ts';
import type { ByteReader } from './rt-input.ts';
import type { HeapRuntime } from './rt-heap.ts';
import { TEXT_HEADER } from './rt-text.ts';

const LF = 0x0a;
const INPUT = TRAP_KINDS.indexOf('input');

export interface LineRuntime {
  // Function index of read_line(): i32. It returns the address of the text cell.
  readLine: number;
}

export function addLineRuntime(m: ModuleBuilder, rt: TrapRuntime, bytes: ByteReader, heap: HeapRuntime): LineRuntime {
  // Locals: 0 = the byte last read, 1 = start (the cell's address), 2 = n (bytes stored so far), 3 = address of the
  // byte being stored. A trap call does not return, so the code after it is not reached.
  const readLine = m.addFunc([], ['i32'], new Op()
    // the first read: end of input before any byte traps input (T8)
    .call(bytes.readByte).localSet(0)
    .localGet(0).i32Const(-1).i32Eq().if_().i32Const(INPUT).call(rt.trap).end()
    // start = (bump + 7) & -8; the length word is at start, the bytes from start + 8
    .globalGet(heap.bump).i32Const(7).i32Add().i32Const(-8).i32And().localSet(1)
    .localGet(1).i32Const(TEXT_HEADER).i32Add().call(heap.reserve)
    .block()
      .loop()
        // end of input after some bytes, or the LF that ends the line (consumed, not stored)
        .localGet(0).i32Const(-1).i32Eq().brIf(1)
        .localGet(0).i32Const(LF).i32Eq().brIf(1)
        // store the byte at start + 8 + n, after making that byte valid
        .localGet(1).i32Const(TEXT_HEADER).i32Add().localGet(2).i32Add().localSet(3)
        .localGet(3).i32Const(1).i32Add().call(heap.reserve)
        .localGet(3).localGet(0).i32Store8(0)
        .localGet(2).i32Const(1).i32Add().localSet(2)
        .call(bytes.readByte).localSet(0)
        .br(0)
      .end()
    .end()
    // the length word, then the bump pointer past the bytes, committed after the read (T11)
    .localGet(1).localGet(2).i64ExtendI32U().i64Store(0)
    .localGet(1).i32Const(TEXT_HEADER).i32Add().localGet(2).i32Add().globalSet(heap.bump)
    .localGet(1),
    ['i32', 'i32', 'i32', 'i32']);

  return { readLine };
}

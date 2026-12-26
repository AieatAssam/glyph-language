// Line reader (RFC 0127, L3 to L5 and L7; Conflicts 3 to 5). Adds read_line(): (i32, i32), which reads the
// next line of standard input and returns it as a Text value (RFC 0122): its byte offset and its byte length.
//   read_line()   reads bytes with read_byte until LF (0x0A). The LF is consumed and not stored. A CR
//                 (0x0D) before it is kept as a byte. End of input after some bytes ends the line. End of
//                 input on the first read traps input (kind index of input in TRAP_KINDS).
//
// Memory: the bytes are written in place at the heap bump pointer, one at a time. The value is (start,
// length), where start is the bump pointer when the call began. When the line ends, the bump pointer is
// moved past the last byte, so the next allocation follows it. Before each byte is stored, the call traps
// memory if the byte would pass HEAP_LIMIT, and then grows the memory to cover it (grow, rt-heap.ts).
//
// Locals: 0 = start, 1 = cur (the address of the next byte to store), 2 = the byte last read.
//
// Import order. addInputRuntime, then addTrapRuntime, then addByteReader, then addHeapRuntime, then
// addReadLine. The imports come first because ModuleBuilder takes every import before any local function.
//
// ponytail: read_byte makes one fd_read call per byte, so a long line costs one syscall per byte. Upgrade
// path: a chunk buffer with its own lookahead. That is not part of RFC 0127.
import { Op, type ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { TRAP_KINDS } from './types.ts';
import type { TrapRuntime } from './rt-trap.ts';
import type { ByteReader } from './rt-input.ts';
import { HEAP_LIMIT, type HeapRuntime } from './rt-heap.ts';

const INPUT = TRAP_KINDS.indexOf('input');
const MEMORY = TRAP_KINDS.indexOf('memory');
const LF = 0x0a;

export interface LineReader {
  // Function index of read_line(): (i32, i32), the byte offset and the byte length of the value.
  readLine: number;
}

// Adds read_line. Call after addHeapRuntime and addByteReader, and after addTrapRuntime.
export function addReadLine(m: ModuleBuilder, rt: TrapRuntime, bytes: ByteReader, heap: HeapRuntime): LineReader {
  const readLine = m.addFunc([], ['i32', 'i32'], new Op()
    // start = cur = the bump pointer
    .globalGet(heap.bump).localTee(0).localSet(1)
    .block()
    .loop()
      .call(bytes.readByte).localSet(2)
      // end of input. No byte stored yet means the first read failed (L5): trap. Otherwise the line ends.
      .localGet(2).i32Const(-1).i32Eq().if_()
        .localGet(1).localGet(0).i32Eq().if_().i32Const(INPUT).call(rt.trap).end()
        .br(2)
      .end()
      // LF ends the line and is not stored (L3)
      .localGet(2).i32Const(LF).i32Eq().brIf(1)
      // the byte at cur needs cur + 1 <= HEAP_LIMIT, so trap when cur >= HEAP_LIMIT (L7). Checked before growth.
      .localGet(1).i32Const(HEAP_LIMIT).i32GeU().if_().i32Const(MEMORY).call(rt.trap).end()
      // cover the byte, then store it and step cur past it
      .localGet(1).i32Const(1).i32Add().call(heap.grow)
      .localGet(1).localGet(2).i32Store8(0)
      .localGet(1).i32Const(1).i32Add().localSet(1)
      .br(0)
    .end()
    .end()
    // the bump pointer moves past the value, then the value is (start, length)
    .localGet(1).globalSet(heap.bump)
    .localGet(0)
    .localGet(1).localGet(0).i32Sub(),
    ['i32', 'i32', 'i32']);

  return { readLine };
}

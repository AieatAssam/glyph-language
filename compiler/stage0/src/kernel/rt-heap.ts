// Heap runtime (RFC 0115, H1, H2, H4 and TR kind memory). A bump pointer hands out blocks from linear
// memory and never moves back. Nothing is freed. The heap holds 2^28 bytes, from HEAP_BASE to HEAP_LIMIT.
// The pointer is a mutable i32 global. It starts at HEAP_BASE, and reset() sets it back there.
//
// Memory layout: the heap begins at HEAP_BASE, above the input, print and trap regions. The fixed
// regions end at INPUT_RESERVED_END (340) at the highest, so HEAP_BASE 512 leaves a gap.
//
// alloc(bytes) aligns the pointer up to 8, traps memory if the block would pass HEAP_LIMIT, grows the
// memory when the block needs more pages, and traps memory if growth fails. The limit check runs before
// any growth, and it compares unsigned, so a negative or huge request traps and does not wrap.
//
// grow(end) is the growth step on its own (RFC 0127 Conflicts 4). It makes the memory cover the bytes
// below end, and traps memory if growth fails. alloc calls it, and so can any other runtime function.
//
// Call addHeapRuntime after addTrapRuntime, because the memory trap calls its trap function. Heap code
// imports nothing. The compiler calls it only when the program uses an array (RFC 0115 A1).
import { Op, type ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import { TRAP_KINDS } from './types.ts';
import type { TrapRuntime } from './rt-trap.ts';

export const HEAP_BASE = 512;
export const HEAP_SIZE = 2 ** 28;
// First byte past the heap (exclusive end).
export const HEAP_LIMIT = HEAP_BASE + HEAP_SIZE;

export interface HeapRuntime {
  // Function index of alloc(bytes: i32): i32. It returns the 8-byte aligned address of the block.
  alloc: number;
  // Function index of reset(). It sets the bump pointer back to HEAP_BASE.
  reset: number;
  // Function index of reserve(end: i32). It makes memory valid below end (exclusive): it traps memory when
  // end is past HEAP_LIMIT, and grows the memory when it is too small, trapping memory if growth fails.
  reserve: number;
  // Global index of the bump pointer. Code that writes at the heap top (rt-line) reads and commits it.
  bump: number;
}

export function addHeapRuntime(m: ModuleBuilder, rt: TrapRuntime): HeapRuntime {
  const bump = m.addGlobal('i32', true, HEAP_BASE);
  // The memory trap kind. A trap call does not return, so the code after it is not reached.
  const memoryKind = TRAP_KINDS.indexOf('memory');

  // Local 1 = pages the end needs.
  const reserve = m.addFunc(['i32'], [], new Op()
    // end > HEAP_LIMIT: trap before any growth
    .localGet(0).i32Const(HEAP_LIMIT).i32GtU().if_()
    .i32Const(memoryKind).call(rt.trap).end()
    // pages = ceil(end / 65536); grow by the difference when the memory is too small
    .localGet(0).i32Const(65535).i32Add().i32Const(16).i32ShrU().localSet(1)
    .localGet(1).memorySize().i32GtU().if_()
    .localGet(1).memorySize().i32Sub().memoryGrow().i32Const(-1).i32Eq().if_()
    .i32Const(memoryKind).call(rt.trap).end()
    .end(),
    ['i32']);

  // Locals: 1 = aligned start, 2 = end (exclusive).
  const alloc = m.addFunc(['i32'], ['i32'], new Op()
    // aligned = (bump + 7) & -8
    .globalGet(bump).i32Const(7).i32Add().i32Const(-8).i32And().localSet(1)
    // bytes > HEAP_LIMIT - aligned, unsigned: trap before any growth
    .localGet(0).i32Const(HEAP_LIMIT).localGet(1).i32Sub().i32GtU().if_()
    .i32Const(memoryKind).call(rt.trap).end()
    // end = aligned + bytes; it cannot wrap, because the check above passed
    .localGet(1).localGet(0).i32Add().localTee(2).call(reserve)
    .localGet(2).globalSet(bump)
    .localGet(1),
    ['i32', 'i32']);

  const reset = m.addFunc([], [], new Op().i32Const(HEAP_BASE).globalSet(bump));

  return { alloc, reset, reserve, bump };
}

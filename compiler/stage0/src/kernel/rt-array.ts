// Array runtime (RFC 0115 A1 to A3, H2, H3). An array is a handle: the address of a 24-byte cell of three
// i64 words, at offsets 0 (length), 8 (data address) and 16 (capacity in elements). make() allocates a cell
// with length 0, data address 0 and capacity 0 (H2). push(h, x) appends x. On a full cell it allocates
// max(4, 2*capacity) elements, copies the old ones, stores the new block and capacity in the cell, and
// abandons the old block (H3). Then it writes x and raises the length, so an unwritten element is never read.
// Call once per module, after addHeapRuntime. push's locals: 2 = new capacity (i64), 3 = new data address,
// 4 = byte offset in the copy loop, 5 = byte count (i32).
// ponytail: the element is an i64 only, and the cell is never freed. Ceiling: the heap is 256 MiB, so a
// program that grows many arrays traps memory. Upgrade path: RFC 0115 open question 2 and a free list later.
import { Op, type ModuleBuilder } from '../../../../toolkit/wasm-encoder.ts';
import type { HeapRuntime } from './rt-heap.ts';
import type { TrapRuntime } from './rt-trap.ts';
import { TRAP_KINDS } from './types.ts';

const CELL_BYTES = 24;
const WORD = 8;
const MIN_CAPACITY = 4;

export interface ArrayRuntime {
  // Function index of make(): i32. It returns a new empty array's cell.
  make: number;
  // Function index of push(h: i32, x: i64). It appends x to the array at h.
  push: number;
  // Function index of get(h: i32, i: i64): i64. It reads element i of the array at h (RFC 0115 A4).
  get: number;
  // Function index of set(h: i32, i: i64, x: i64). It writes element i of the array at h (RFC 0115 A5).
  set: number;
  // Function index of reset(): the heap's bump pointer goes back to HEAP_BASE (RFC 0115 H4). The compiler calls it
  // on entry to main and to each example, so no earlier run's blocks are reused by mistake.
  reset: number;
}

export function addArrayRuntime(m: ModuleBuilder, heap: HeapRuntime, rt: TrapRuntime): ArrayRuntime {
  const make = m.addFunc([], ['i32'], new Op()
    .i32Const(CELL_BYTES).call(heap.alloc).localTee(0)
    .i64Const(0).i64Store(0)
    .localGet(0).i64Const(0).i64Store(WORD)
    .localGet(0).i64Const(0).i64Store(2 * WORD)
    .localGet(0), ['i32']);

  // Grow when length equals capacity. Then write x at data + 8 * length, and raise the length by 1.
  const grow = new Op()
    // newCap = 2 * capacity, raised to MIN_CAPACITY when that is smaller
    .localGet(0).i64Load(2 * WORD).localGet(0).i64Load(2 * WORD).i64Add().localSet(2)
    .localGet(2).i64Const(MIN_CAPACITY).i64LtS().if_()
    .i64Const(MIN_CAPACITY).localSet(2).end()
    // bytes = newCap * 8, the new block; its address goes to local 3
    .localGet(2).i64Const(WORD).i64Mul().i32WrapI64().localTee(5).call(heap.alloc).localSet(3)
    // copy the old length * 8 bytes, one word at a time, from the old block to the new one
    .localGet(0).i64Load(0).i64Const(WORD).i64Mul().i32WrapI64().localSet(5)
    .i32Const(0).localSet(4)
    .block().loop()
    .localGet(4).localGet(5).i32GeU().brIf(1)
    .localGet(3).localGet(4).i32Add()
    .localGet(0).i64Load(WORD).i32WrapI64().localGet(4).i32Add().i64Load(0)
    .i64Store(0)
    .localGet(4).i32Const(WORD).i32Add().localSet(4)
    .br(0).end().end()
    // the cell takes the new block and its capacity; the old block is abandoned
    .localGet(0).localGet(3).i64ExtendI32U().i64Store(WORD)
    .localGet(0).localGet(2).i64Store(2 * WORD);

  const push = m.addFunc(['i32', 'i64'], [], new Op()
    .localGet(0).i64Load(0).localGet(0).i64Load(2 * WORD).i64Eq().if_()
    .emit(...grow.code)
    .end()
    // address of element length: data + 8 * length
    .localGet(0).i64Load(WORD).i32WrapI64()
    .localGet(0).i64Load(0).i32WrapI64().i32Const(WORD).i32Mul().i32Add()
    .localGet(1).i64Store(0)
    // length = length + 1
    .localGet(0)
    .localGet(0).i64Load(0).i64Const(1).i64Add()
    .i64Store(0),
    ['i64', 'i32', 'i32', 'i32']);

  // check(h, i) traps index when i is below 0 or not below the length. Both compares are signed i64.
  const check = m.addFunc(['i32', 'i64'], [], new Op()
    .localGet(1).i64Const(0).i64LtS()
    .localGet(1).localGet(0).i64Load(0).i64GeS()
    .i32Or().if_()
    .i32Const(TRAP_KINDS.indexOf('index')).call(rt.trap)
    .end());

  // The element address is data + 8 * i. The index fits an i32, because the length does.
  const get = m.addFunc(['i32', 'i64'], ['i64'], new Op()
    .localGet(0).localGet(1).call(check)
    .localGet(0).i64Load(WORD).i32WrapI64()
    .localGet(1).i32WrapI64().i32Const(WORD).i32Mul().i32Add()
    .i64Load(0));

  const set = m.addFunc(['i32', 'i64', 'i64'], [], new Op()
    .localGet(0).localGet(1).call(check)
    .localGet(0).i64Load(WORD).i32WrapI64()
    .localGet(1).i32WrapI64().i32Const(WORD).i32Mul().i32Add()
    .localGet(2).i64Store(0));

  return { make, push, get, set, reset: heap.reset };
}

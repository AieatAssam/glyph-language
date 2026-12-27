// Kernel value types, trap kinds and limits (RFC 0020: Types, TR1, TR2, TR3; RFC 0114 adds input;
// RFC 0115 adds index and memory). Constants and type names only. Nothing here does I/O or allocates.

// Int is a signed 64-bit two's complement integer (T1). The compiler holds it as bigint.
export type Int = bigint;
// Bool is true or false (T2).
export type Bool = boolean;
// Text is an immutable sequence of UTF-8 bytes (T3).
export type Text = Uint8Array;

// The range of Int (T1).
export const INT_MAX = 9223372036854775807n;
export const INT_MIN = -9223372036854775808n;

// Trap kinds (TR1, amended by RFC 0114, RFC 0115 and RFC 0124). A trap writes its line to standard error and exits with
// status 1. The order is fixed: the index of a kind is the table index rt-trap uses for it. New kinds are
// appended, so existing indexes never change.
export const TRAP_KINDS = [
  'overflow',
  'divide-by-zero',
  'stack-exhausted',
  'step-exhausted',
  'input',
  'index',
  'memory',
  'byte-range',
] as const;
export type TrapKind = (typeof TRAP_KINDS)[number];

export const TRAP_LINE: Readonly<Record<TrapKind, string>> = {
  overflow: 'trap: overflow',
  'divide-by-zero': 'trap: divide-by-zero',
  'stack-exhausted': 'trap: stack-exhausted',
  'step-exhausted': 'trap: step-exhausted',
  input: 'trap: input',
  index: 'trap: index',
  memory: 'trap: memory',
  'byte-range': 'trap: byte-range',
};

// Largest call depth before a trap (TR2). A call that would make the depth 10001 traps.
export const MAX_DEPTH = 10000;

// Largest number of while-condition evaluations in one call frame before a trap (TR3). Each frame has
// its own count, starting at 0.
export const MAX_STEPS = 10000000;

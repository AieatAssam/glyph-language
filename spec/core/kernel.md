# Kernel

Normative. Covers the kernel forms of RFC 0109 that the core spec states, and the arrays of RFC 0115: declarations, traps and the trap line. Syntax is `grammar.md`, as RFC 0109 and RFC 0115 amend it. The card is at the top of `spec/card.md`.

## Declarations

```
decl = IDENT [ "(" param { "," param } ")" ] [ rtype ] [ "io" ] block { "example" expr }
```

The declaration has no `fail` mark. `fail` is a keyword (`lexical.md`), so a `fail` where a mark or a block is expected is E0100 at it.

F1. A declaration with no parameters has no parentheses: `f{}`. `f()` is never a declaration.

F7. Any function may trap; no mark says so. A declaration carries no mark for traps, and a function that cannot trap carries none either.

## Traps

TR1. A trap writes one line to standard error, `trap: <kind>`, then LF, and exits with status 1. The line is plain text, not JSON, and a run writes nothing else to standard error. Output written before the trap stays written. The kinds are:

- `overflow`: integer `+`, `-`, `*` or unary `-` leaves the 64-bit range, or `/` of the minimum by `-1`.
- `divide-by-zero`: `/` or `%` with a zero divisor.
- `stack-exhausted`: TR2.
- `step-exhausted`: TR3.
- `input`: `input()` reads no integer from standard input. The input ends before a digit, the first byte after the separators is neither `-` nor a digit, a `-` is not followed by a digit, or the value is out of range (RFC 0114, I5).
- `index`: `a[i]` or `a[i]=x` with `i` below 0 or not below the length of `a` (A4, A5).
- `memory`: an array needs more of the heap than the heap holds, in `arr()` or `push` (H1, H3).

TR2. `main` is at call depth 1. A call that would make the depth 10001 traps `stack-exhausted`. The depth is checked at each function entry.

TR3. Each call frame has its own counter, starting at 0. Each evaluation of a `while` condition in that frame adds 1. An evaluation that would make the count exceed 10000000 traps `step-exhausted`.

## Arrays

Normative for RFC 0115. `[Int]` is the one array type. An array is a growable sequence of `Int`, held by a handle.

T1. `[Int]` is the type of an array of `Int`. It may be a parameter type and the result type. In a type, `[` must be followed by `Int` and then `]`; any other token there is E0100 at that token, so `f(a[Bool])Int{...}` is E0100 at `Bool`. `[` and `]` are tokens (`lexical.md` rule 10).

A1. `arr()` takes no arguments and has type `[Int]`. It returns a new empty array (H2).

A2. `len(a)` takes one `[Int]` and has type `Int`. It is the number of elements.

A3. `push(a,x)` takes an `[Int]` and an `Int`. It has no value, so it is a statement only (RFC 0109 T5): a use of it as a value is E0200 at the call. It appends `x` (H3).

A4. `a[i]` is an expression of type `Int`, with the grammar `NAME "[" expr "]"`. The indexed item must be a name bound to an array, else E0200 at the name. The index must be `Int`, else E0200 at the index. A `[` after anything other than a name, such as `1[0]` or `a[i][j]`, is E0100 at the `[`. A `[` in a type, as in T1, is not this rule.

A5. `a[i]=x` is a statement with the grammar `NAME "[" expr "]" "=" expr`. It is not an assignment to a name, so B2 does not apply (M2). The name must be an array, the index `Int` and the value `Int`, each else E0200 at the item that is wrong.

A6. `arr`, `len` and `push` are reserved names, as RFC 0109 B5 reserves its names: a binding, parameter or function with one of them is E0300 at the name. Used without a call, one is E0301 at the name.

A7. Errors use RFC 0109 codes: a wrong argument type is E0200 at the argument; a wrong argument count is E0200 at the callee name (E6); `print` of an array is E0200 at the argument (P1); `==` or `!=` with an array operand is E0200 at the operator (E3).

M1. An array value is a handle. A `let`, a `var`, a call's argument, a `ret` and an element write copy nothing: the binding, parameter or result holds the same array. After `var b=a`, `a` and `b` name one array.

M2. `let` and `var` decide only whether a name may be assigned (B2). `push(a,x)` and `a[i]=x` change the contents of the array that a `[Int]` name refers to, whether the name is a `let`, a `var` or a parameter. `a=e` to a `let` or a parameter is still E0303.

M3. `==` and `!=` on arrays are E0200 at the operator (E3). `print` of an array is E0200 at the argument (A7).

H1. The heap is linear memory after the static data. A bump pointer hands out blocks from it and never moves back; nothing is freed. The heap holds 2^28 bytes (256 MiB). A request that would pass its end traps `memory`.

H2. An array is a cell of three 8-byte words: its length, the address of its data, and its capacity in elements. `arr()` allocates a cell with length 0, data address 0 and capacity 0.

H3. `push` on a full array (length equal to capacity) allocates a data block of `max(4, 2*capacity)` elements, copies the elements into it, stores its address and capacity in the cell, and abandons the old block. Then it stores `x` as element number `length`, and adds 1 to the length.

H4. Elements are 8-byte two's complement. Only elements 0 to length-1 can be read or written. Each run of `main` and each example starts with an empty heap, so no block from an earlier run or example is reachable.

EX. An example may call `arr()` and `len`, and read `a[i]`, since none of these has `io`.

## Standard input

Normative for RFC 0114 and RFC 0129. The rules labelled M1 to M8 in this section are RFC 0129's; the M1 to M3 above are RFC 0115's. The built-ins `input()` (RFC 0114) and `more()` (RFC 0129) read standard input.

I1. `input` and `more` are reserved names (RFC 0114 I1, RFC 0129 M1): a binding, parameter or function with one of them is E0300 at the name. Used without a call, one is E0301 at the name.

M1. `more()` takes no arguments and has type `Bool`. It is a built-in, not a declaration. An argument is E0200 at the callee name, as for `input()`.

M2. `more()` has the `io` effect. A call from a function without `io`, or from an example, is E0400 at `more`.

M3. Each call reads standard input (WASI preview 1 `fd_read` on descriptor 0), in this order:
  a. It skips bytes 0x20, 0x09, 0x0D and 0x0A.
  b. If the input has ended, it returns `false`.
  c. Otherwise it returns `true`. It does not consume the byte it found.

M4. A call never traps. A byte that `input()` would reject makes `more()` return `true`.

M5. Once a call returns `false`, every later call returns `false`.

M6. The only bytes a call consumes are those skipped in M3a. No other effect is visible (RFC 0114 I7).

M7. After `more()` returns `false`, `input()` traps `input` (RFC 0114 I5a). After `more()` returns `true`, `input()` returns a value or traps `input` (RFC 0114 I5b to I5d). Both built-ins share one lookahead.

M8. Only `more` and `input` read standard input (RFC 0114 I8, RFC 0129 M8).

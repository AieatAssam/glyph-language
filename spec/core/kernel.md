# Kernel

Normative. Covers the kernel forms of RFC 0109 that the core spec states, the arrays of RFC 0115, the text values of RFC 0128 and the bytes of RFC 0124: declarations, traps and the trap line. Syntax is `grammar.md`, as RFC 0109, RFC 0115, RFC 0124 and RFC 0128 amend it. The card is at the top of `spec/card.md`.

## Declarations

```
decl = IDENT [ "(" param { "," param } ")" ] [ rtype ] [ "io" ] block { "example" expr }
```

The declaration has no `fail` mark. `fail` is a keyword (`lexical.md`), so a `fail` where a mark or a block is expected is E0100 at it.

F1. A declaration with no parameters has no parentheses: `f{}`. `f()` is never a declaration.

F7. Any function may trap; no mark says so. A declaration carries no mark for traps, and a function that cannot trap carries none either.

## Traps

TR1. A trap writes one line to standard error, `trap: <kind>`, then LF, and exits with status 1. The line is plain text, not JSON, and a run writes nothing else to standard error. Output written before the trap stays written. The kinds are (amended by RFC 0124 Y8, which adds `byte-range`):

- `overflow`: integer `+`, `-`, `*` or unary `-` leaves the 64-bit range, or `/` of the minimum by `-1`.
- `divide-by-zero`: `/` or `%` with a zero divisor.
- `stack-exhausted`: TR2.
- `step-exhausted`: TR3.
- `input`: `input()` reads no integer from standard input. The input ends before a digit, the first byte after the separators is neither `-` nor a digit, a `-` is not followed by a digit, or the value is out of range (RFC 0114, I5). Also `line()` finds the input at its end before any byte (RFC 0128 T8).
- `index`: `a[i]` or `a[i]=x` with `i` below 0 or not below the length of `a` (A4, A5); or `at(t,i)` with `i` outside the text (RFC 0128 T7).
- `memory`: an array needs more of the heap than the heap holds, in `arr()` or `push` (H1, H3); or `line()` needs more of it than the heap holds (RFC 0128 T11).
- `byte-range`: `byte(n)` with `n` below 0 or above 255 (RFC 0124 Y4, Y8).

TR2. `main` is at call depth 1. A call that would make the depth 10001 traps `stack-exhausted`. The depth is checked at each function entry.

TR3. Each call frame has its own counter, starting at 0. Each evaluation of a `while` condition in that frame adds 1. An evaluation that would make the count exceed 10000000 traps `step-exhausted`.

## Print

Normative for RFC 0130. Rules P1 to P3 replace RFC 0109 P1.

P1. `print` takes one or more expressions separated by `,`: `"print" expr { "," expr }`. A comma with no expression before it or after it is E0100 at the token that follows the comma, so `print,1` is E0100 at `1`, and `print 1,` is E0100 at `}`. A comma inside `( )` is not a list separator: `print(1,2)` is E0100 at the comma.

P2. Each expression has type `Int` (or `Text`, as RFC 0128 says). Any other type, such as `Bool` or an array, is E0200 at that expression, so `print 1,1<2` is E0200 at `1<2`.

P3. The expressions are evaluated left to right. If all of them succeed, their values are written in order with no gap: an `Int` in decimal, then one LF. If any expression traps, no byte of that `print` is written, so `print 1,9/(1-1)` writes nothing and traps `divide-by-zero`.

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

M1. An array value is a handle. A `let`, a `var`, a call's argument, a `return` and an element write copy nothing: the binding, parameter or result holds the same array. After `var b=a`, `a` and `b` name one array.

M2. `let` and `var` decide only whether a name may be assigned (B2). `push(a,x)` and `a[i]=x` change the contents of the array that a `[Int]` name refers to, whether the name is a `let`, a `var` or a parameter. `a=e` to a `let` or a parameter is still E0303.

M3. `==` and `!=` on arrays are E0200 at the operator (E3). `print` of an array is E0200 at the argument (A7).

H1. The heap is linear memory after the static data. A bump pointer hands out blocks from it and never moves back; nothing is freed. The heap holds 2^28 bytes (256 MiB). A request that would pass its end traps `memory`.

H2. An array is a cell of three 8-byte words: its length, the address of its data, and its capacity in elements. `arr()` allocates a cell with length 0, data address 0 and capacity 0.

H3. `push` on a full array (length equal to capacity) allocates a data block of `max(4, 2*capacity)` elements, copies the elements into it, stores its address and capacity in the cell, and abandons the old block. Then it stores `x` as element number `length`, and adds 1 to the length.

H4. Elements are 8-byte two's complement. Only elements 0 to length-1 can be read or written. Each run of `main` and each example starts with an empty heap, so no block from an earlier run or example is reachable.

EX. An example may call `arr()` and `len`, and read `a[i]`, since none of these has `io`.

## Text

Normative for RFC 0128. Rules T1 to T12 are RFC 0128's; they replace RFC 0109 T3 (text is only a `print` argument) and amend RFC 0109 B5 (reserved names). The number T1 is also used by the arrays section above, which cites RFC 0115. Cite each as `RFC 0128 T1` or `RFC 0115 T1`.

T1. `Text` is a type name and a reserved name, like `input` in RFC 0114 I1. `Text`, `line` and `at` are reserved: a binding, parameter or declaration that takes one is E0300 at the name. `Text` used as a value is E0301 at the name.

T2. A text literal `"..."` is an expression of type `Text` wherever an expression may stand. Its value is its bytes after the card's escapes (`\"` and `\\`).

T3. `Text` may be the type of a `let`, a `var`, a parameter, or the result `R`. Assignment `x=e` to a `var` takes a `Text` expression. A `type` field stays `Int` or `Bool`.

T4. A `Text` value is immutable. Two values are equal when their byte sequences are equal.

T5. `==` and `!=` take two `Text` operands and give `Bool`. Mixing `Text` with `Int` or `Bool` in `==` or `!=` is E0200 at the operator. `<`, `<=`, `>` and `>=` with `Text` operands are E0200 at the operator.

T6. `len(t)` takes one `Text` and gives its byte count as `Int`. The argument's static type picks the rule: `len` of an array is RFC 0115's (A2). Any other argument type is E0200 at the argument.

T7. `at(t,i)` takes a `Text` and an `Int` and gives the byte at index i (0 is the first) as an `Int` from 0 to 255. If i is below 0 or at or above `len(t)`, it traps `index`.

T8. `line()` takes no arguments and has type `Text`. It has the `io` effect: a call without `io` is E0400 at `line`. Each call reads standard input from the current position: it reads bytes up to, not including, the next LF (0x0A), then consumes that LF. A CR byte is data. If input ends after one or more bytes were read, the call returns them, so a final line with no LF is returned. If input is at its end before any byte, the call traps `input`.

T9. `line()` and `input()` read the same stream. `input()` does not consume the byte that ends its digits, so `line()` after it returns the rest of that line, which is `""` when the next byte is LF.

T10. `print e` accepts a `Text` expression of any form. It writes the value's bytes, then LF.

T11. A `line()` result is allocated in the bump heap (H1). If it cannot be, the call traps `memory`. `Text` has no other allocation.

T12. No conversion exists between `Text` and `Int` or `Bool`. No operator exists on `Text` except T5.

Normative for RFC 0129. Rules M1 to M8 are RFC 0129's. They amend RFC 0114 I1 (reserved names) and the card line for `input`.

M1. `more()` is a call of type `Bool` with no arguments. It is a built-in, not a declaration. `more` is a reserved name: a binding, parameter or declaration that takes it is E0300 at the name. `more` used without `()` is E0301 at the name.

M2. `more()` has the `io` effect. A call from a function without `io`, or from an example, is E0400 at `more`.

M3. Each call reads standard input (WASI preview 1 `fd_read` on descriptor 0), in this order: a. it skips bytes 0x20, 0x09, 0x0D and 0x0A; b. if the input has ended, it returns `false`; c. otherwise it returns `true` and does not consume the byte it found.

M4. A call never traps. A byte that `input()` would reject makes `more()` return `true`.

M5. Once a call returns `false`, every later call returns `false`.

M6. The bytes a call consumes are only those skipped in M3a.

M7. After `more()` returns `false`, `input()` traps `input` (RFC 0114 I5a). After `more()` returns `true`, `input()` returns a value or traps `input` (RFC 0114 I5b to I5d).

M8. Only `more` and `input` (and `line`) read standard input (RFC 0114 I8).

## Byte

Normative for RFC 0124. Rules Y1 to Y9 are RFC 0124's. They amend RFC 0109 T6 (type positions, as `records.md` D4 states it) and TR1 (above).

Y1. `Byte` is a type name. A `Byte` value is an integer from 0 through 255.

Y2. A `Byte` may be a parameter type, the result type, and the type of a `let` or `var`, which takes it from its initializer. It is not a field type (`records.md` D4) and not an array element (T1 accepts `[Int]` only). A `Byte` used as a value is E0301 at the name, as RFC 0109 T6 requires.

Y3. No literal has type `Byte`. A `Byte` value comes only from a call to `byte`.

Y4. Two built-in functions exist. Both are pure, so neither has the `io` mark:

- `byte(n Int) Byte`. If `n` is between 0 and 255 inclusive, the result is `n` as a `Byte`. Otherwise the run traps `byte-range` (Y8).
- `int(b Byte) Int`. The result is the same number as an `Int`. It never traps.

Argument types match exactly, as rule E6 of RFC 0109 requires. `int(1)` and `byte(b)` with `b` a `Byte` are E0200 at the argument.

Y5. No operator takes a `Byte` operand. Each use is E0200 at the operator (RFC 0109 E3). This includes `==` and `!=`. To compare two bytes, convert each with `int`.

Y6. `print` takes an `Int` or a `Text` value (P2, T10). A `Byte` is printed as `print int(b)`. Any other `print` of a `Byte` is E0200 at the expression.

Y7. `Byte`, `byte` and `int` are reserved names (RFC 0109 B5). A binding, parameter or declaration that takes one is E0300 at the name.

Y8. TR1 gains the kind `byte-range`. A call to `byte` with an argument outside 0 through 255 writes `trap: byte-range` and exits with status 1. Output written before the trap stays written.

Y9. A call to `byte` or `int` may appear in an example, since neither has `io` (EX). An example that traps is E0202 (`spec/card.md`).

Diagnostics. RFC 0124 adds no code. It uses E0200, E0202, E0301 and E0300 with the meanings given above.

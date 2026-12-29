---
status: accepted
votes:
  designer-prag: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: arrays-int
Amends: RFC 0104 (lexical-syntax-v6, with RFC 0113): the token set (`[` and `]`) and the `type` and `primary` productions. RFC 0109 (kernel-v47): T6, F1 (`R`), B5 and F6 (reserved names, extended by RFC 0114 I1), and TR1 (trap kinds).
Depends on: RFC 0109, RFC 0113 (spellings `while`, `return`, `print`), RFC 0114.

## Summary

One growable array type, `[Int]`, with `arr()` (empty array), `len(a)`, `push(a,x)`, and `a[i]` read or `a[i]=x` write. An array is a handle: nothing is copied. Trap kinds `index` and `memory` are added. No diagnostic code is added.

## Motivation

Readiness checklist item `arrays-buffers` (spec section 9) is open. RFC 0114 gives one `Int` per call, and nothing keeps several values, so a program that reverses or sorts its input has nowhere to put them. Byte buffers wait for a byte type.

Earlier array drafts (0008 to 0097) were rejected with no recorded reasons. This one takes the smallest surface. Its contested choice, handle semantics, is M1 to M2.

## Design

Normative. Each rule binds implementers.

T1. `[Int]` is a growable array of `Int`, the only array type. It may be a parameter type and the result type `R`. `[` and `]` are tokens. A `[` followed by anything but `Int` in a type is E0100 at that token.

A1. `arr()` takes no arguments and has type `[Int]`. It returns a new empty array (H2).

A2. `len(a)` takes one `[Int]` and has type `Int`.

A3. `push(a,x)` takes an `[Int]` and an `Int`. It has no value, so it is a statement only (RFC 0109 T5). It appends `x` (H3).

A4. `a[i]` is an expression of type `Int`. Its grammar is `NAME "[" expr "]"`: the indexed item must be a name. A `[` after anything else, such as `1[0]` or `a[i][j]`, is E0100 at the `[`.

A5. `a[i]=x` is a statement with the grammar `NAME "[" expr "]" "=" expr`. It is not a name assignment, so B2 does not apply (M2).

A6. `arr`, `len` and `push` are reserved names: a binding, parameter or declaration with one of them is E0300 at the name. Used without a call, one is E0301 at the name.

A7. Errors use RFC 0109 codes: a wrong argument type or index is E0200 at the argument; a wrong count is E0200 at the callee name (E6); `a[i]` on a non-array name is E0200 at `a`; `push` as a value is E0200 at the call (T5).

M1. An array value is a handle. `let`, `var`, a call's argument, `ret` and element writes copy nothing: the binding, parameter or result holds the same array. After `var b=a`, `a` and `b` name one array.

M2. `let` and `var` control only whether a name can be reassigned (RFC 0109 B2). `push(a,x)` and `a[i]=x` change the contents of the array a name refers to, for any `[Int]` name, including a `let` and a parameter. `a=...` to a `let` or parameter is still E0303.

M3. `==` and `!=` on arrays are E0200 at the operator (RFC 0109 E3). `print` of an array is E0200 at the argument (P1).

H1. The heap is linear memory after the static data, handed out by a bump pointer that never moves back. Nothing is freed. The heap holds 2^28 bytes (256 MiB). A request that would pass the end traps `memory`.

H2. An array is a cell of three 8-byte words: length, data address and capacity in elements. `arr()` allocates a cell with length 0, data address 0 and capacity 0.

H3. `push` on a full array (length equal to capacity) allocates a data block of `max(4, 2*capacity)` elements, copies the elements into it, stores its address and capacity in the cell, and abandons the old block. Then it stores `x` and adds 1 to the length.

H4. Elements are 8-byte two's complement. Only elements 0 to length-1 can be read. Each run and each example starts with an empty heap.

TR. RFC 0109 TR1 gains two kinds. `index`: `a[i]` or `a[i]=x` with `i` below 0 or not below the length. `memory`: H1 or H3 needs more than the heap holds, including in `arr()`.

EX. Examples may call `arr()`, `len` and read `a[i]`, as none has `io`.

## Alternatives

- **Copy on bind, pass and return.** Rejected. Each use copies the whole array with no sign in the text. M1 has the same meaning at no cost.
- **`at(a,i)` and `set(a,i,x)` calls.** Rejected by the counter: 25 tokens against 22 (Cost).
- **`Ints` or `Array` for the type.** `Ints` costs one token more than `[Int]` (10 to 9). `Array` ties at 9 but names no element type, so `[Bool]` later needs a new form.
- **`arr(n)` with a capacity, or an allocation mark.** Rejected. `push` doubles capacity, so no capacity is needed. Principle 3 exempts a mark the compiler works out from the body, and no caller's rule depends on allocation (compare RFC 0109 F7).

## Cost

Measured with `sbx python3 -m tools.check.tokens --text`, canonical layout, RFC 0113 spellings:

| Program | Tokens |
| --- | --- |
| `main io{var a=arr()push(a,4)a[0]=5 print a[0]}` | 22 |
| the same with `set(a,0,5)` and `print at(a,0)` | 25 |
| the `sum` program in the test plan | 60 |
| `f(a[Int])Int{return 0}` | 9 |
| `f(a Ints)Int{return 0}` | 10 |
| `trap: index`, `trap: memory` | 3 each |

Card: the kernel card in this spelling counts 311 tokens (RFC 0113 gives 251), so about 60 more, under the 2,000 cap. The lexical card drops `[ ]` from E0001. Core spec: adds T1, A1 to A7, M1 to M3, H1 to H5, TR and EX; its total is not measured here.

## Test plan

Conformance tests live in `conformance/arrays/`. Ids are `arrays/<name>`. Programs are in canonical layout. Each test's `rfc:` line names this RFC.

Run tests (exit 0; stdout as stated):

- `arrays/push-len`: `main io{var a=arr()push(a,4)push(a,5)print len(a)}`. Stdout `2`.
- `arrays/index-rw`: `main io{var a=arr()push(a,4)a[0]=5 print a[0]}`. Stdout `5`.
- `arrays/sum`: `sum(a[Int])Int{var s=0 var i=0 while i<len(a){s=s+a[i]i=i+1}return s}example sum(arr())==0 main io{var a=arr()push(a,4)push(a,5)print sum(a)}`. Stdout `9`.
- `arrays/alias`: `main io{var a=arr()var b=a push(b,7)print a[0]}`. Stdout `7`.
- `arrays/grow`: `main io{var a=arr()var i=0 while i<100{push(a,i)i=i+1}print len(a)print a[99]}`. Stdout `100`, `99`.
- `arrays/param-write`: `add1(a[Int]){push(a,1)}` and `main io{var a=arr()add1(a)print a[0]}`. Stdout `1`.
- `arrays/let-contents`: `main io{let a=arr()push(a,2)print a[0]}`. Stdout `2`.
- `arrays/example`: `first(n Int)Int{return n}example len(arr())==0 main io{print first(3)}`. Stdout `3`.

Trap tests (exit 1; stdout as stated; stderr as stated):

- `arrays/trap-index-read`: `main io{var a=arr()print a[0]}`. Stdout none. Stderr `trap: index`.
- `arrays/trap-index-write`: `main io{var a=arr()a[0]=1}`. Stdout none. Stderr `trap: index`.
- `arrays/trap-index-neg`: `main io{var a=arr()push(a,1)print a[-1]}`. Stdout none. Stderr `trap: index`.
- `arrays/trap-memory`: `grab(n Int)Int{var a=arr()var i=0 while i<1000000{push(a,i)i=i+1}return grab(n+1)}` and `main io{print grab(0)}`. Stdout none. Stderr `trap: memory`, in about 16 frames.

Compile-error tests (one record each; code and span as stated):

- `arrays/err-elem`: `f(a[Bool])Int{return 0}` and `main io{}`. E0100 at the `Bool`.
- `arrays/err-eq`: `main io{var a=arr()print a==a}`. E0200 at the `==`.
- `arrays/err-print`: `main io{print arr()}`. E0200 at the `arr()`.
- `arrays/err-reserved`: `main io{let len=1}`. E0300 at the `len`.
- `arrays/err-value`: `main io{print arr}`. E0301 at the `arr`.
- `arrays/err-push-value`: `main io{var a=arr()print push(a,1)}`. E0200 at the `push(a,1)`.
- `arrays/err-index-type`: `main io{var a=arr()print a[true]}`. E0200 at the `true`.
- `arrays/err-not-name`: `main io{print 1[0]}`. E0100 at the `[`.

## Open questions

1. Handle semantics (M1 to M2) is the choice most likely to be contested. The alternative, copy on bind, is rejected above for cost.
2. Allocation is unmarked. A reader who takes principle 3 strictly needs a mark, and then A1 and A3 change.
3. `trap-memory` runs about 16 million pushes. A reviewer may drop it.
4. No array literal, `pop`, or printing of arrays. Each is a later decision.

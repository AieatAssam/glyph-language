# Kernel

Normative. Covers the kernel forms of RFC 0109 that the core spec states: declarations, traps and the trap line. Syntax is `grammar.md`, as RFC 0109 amends it. The card is at the top of `spec/card.md`.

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

TR2. `main` is at call depth 1. A call that would make the depth 10001 traps `stack-exhausted`. The depth is checked at each function entry.

TR3. Each call frame has its own counter, starting at 0. Each evaluation of a `while` condition in that frame adds 1. An evaluation that would make the count exceed 10000000 traps `step-exhausted`.

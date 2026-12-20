---
status: rejected
votes:
  designer-min: approve
  designer-safe: reject
  impl-1: reject
  impl-2: reject
  tester: reject
---
# RFC draft: Text values

Class: language
Slug: text-value
Amends: RFC 0109 (kernel-v47: T3, E3, P1, TR1, and the card's Types and literal lines); RFC 0104 (G4, for the name `Text` in a type position only)
alters_tests: true

## Summary

`Text` becomes a value type. A text value can be bound, passed, returned, compared for equality, and printed. One built-in, `line()`, reads the next line of standard input as a `Text`. The text literal becomes an ordinary expression. No other text operation is added.

## Motivation

The benchmark findings show that most first attempts that fail do not fail on syntax. 58 of 180 first attempts (32%) were stopped by E0001, and the source the model wrote was a prose refusal, not a program. The quoted text reads: "The kernel has no text values to hold a line or a word", and "I can't write this faithfully in Glyph as specified". The model could not express a task that reads a line of input and compares or repeats it, because the kernel has no `Text` value. RFC 0109 T3 and E3 state the gap: "Text is not a type" and "`Text` has no equality", with the text type "staged for the standard library RFC". This RFC is that step, limited to holding a line. Splitting words is not in it.

Expected change: the E0001 refusal count in the next findings should fall for tasks that read a line. Cost section gives the counts.

## Design

V1. `Text` is a type name. In a type position it is accepted and denotes the text type. `Text` is not a keyword. Binding `Text` as a name is E0300, as for `Int` and `Bool`.

V2. A text literal `"..."` is an expression of type `Text`. It may appear wherever an expression may appear. The form `put"..."` stays the canonical way to print a literal.

V3. A `Text` value may be bound by `let` and `var`, assigned to a `var`, passed as an argument, held by a parameter of type `Text`, and returned by `ret` from a function whose result type is `Text`. A function with a `Text` result is declared as `name(p Text) Text{...}`.

V4. `==` and `!=` accept two `Text` operands. They are true when the two values have the same bytes, in the same order and of the same length. Their result is `Bool`. `<`, `<=`, `>`, `>=`, `+`, `-`, `*`, `/`, `%` and unary `-` take `Text` operands as E0200 at the operator, as they do for any other wrong type (E9).

V5. `line()` is a built-in function with the `io` mark. It returns the next line of standard input as a `Text`, without its LF. A CR before the LF is kept as a byte of the text. A last line with no LF is returned as it is. An empty line returns the empty text. When no bytes remain, `line()` traps `input`, as `input()` does (RFC 0114). The name `line` is reserved: binding it, or declaring a function with that name, is E0300, as for `input`.

V6. `put e` accepts an `Int`, a `Text` value, or a text literal. It writes the bytes of the text, then LF, as P2 of RFC 0109 states.

V7. Every other rule keeps its meaning. A `Text` where an `Int` or `Bool` is required is E0200, as before. `ex e` requires `Bool` and calls no io function or `line()`, as before.

V8. Storage. A `Text` value produced by `line()` is written into linear memory by the bump allocator and is not freed. A bump allocation that does not fit in the region traps `memory`. `memory` is a new trap kind, added to TR1 as the fifth kind. This RFC adds no free list and no reference count. Arenas (the designer memory rule) are the later way to reclaim.

V9. Diagnostics. No new code is added. Each new rule uses an existing code: E0200, E0300, E0100 (`Text` in a type position is now valid, so no E0100 for it).

## Alternatives

- Keep `Text` output-only and add nothing. Rejected: the 58 refusals in the findings stay. No in-force form reads a line.
- Add `Text` as a type with literals and `put`, but no `line()`. Rejected: a program still cannot hold any input text, which is the refusal the findings quote.
- Make `input()` return `Text` for lines. Rejected: `input()` reads an `Int` in RFC 0114 and its tests depend on that.
- Add word splitting in the same RFC. Rejected: a second decision. The next RFC can add `split` once the findings show the need.

## Cost

Token counts are from `sbx python3 -m tools.check.tokens --text`:

- `main io{let s=line()put s}`: 10 tokens. No in-force form exists; the program cannot be written.
- `main io{let a=line()let b=line()if a==b{put"same"}else{put"differ"}}`: 26 tokens.
- `echo(s Text) Text{ret s}main io{put echo(line())}`: 17 tokens.

Card (`spec/card.md`). The Types line goes from `Types: Int, Bool, declared. Text literal only as the whole argument of put.` (18 tokens) to `Types: Int, Bool, Text, declared. Text literal is an expression of type Text.` (19 tokens). The trap line gains `memory`. The lexical and diagnostic blocks do not change. Core spec: RFC 0109 T3, E3, P1 and TR1 are replaced by V1 to V8. Net change is one rule added, and the amended rules shrink; the spec-core token count must be measured after the PR and must stay under 12,000.

Conformance tests altered: `kernel/kc-text-let` (RFC 0109) expects E0200 for `main io{let t="x"}`. That program is now valid, so the PR rewrites the test to expect a run. The kc-text-cmp test (`1=="a"`, E0200 on mixed types) keeps its meaning.

## Test plan

Run tests (stdin shown where used):

- `kernel/text-let-put`: `main io{let s=line()put s}`, stdin `hi` LF; output `hi` LF.
- `kernel/text-eq`: `main io{let a=line()let b=line()if a==b{put"same"}else{put"differ"}}`, stdin `x` LF `x` LF; output `same` LF.
- `kernel/text-eq-differ`: same program, stdin `x` LF `y` LF; output `differ` LF.
- `kernel/text-param-ret`: `echo(s Text) Text{ret s}main io{put echo("ok")}`; output `ok` LF.
- `kernel/text-line-empty`: `main io{put line()}`, stdin LF only; output LF.
- `kernel/text-line-eof`: `main io{put line()}`, stdin empty; no output, stderr `trap: input`, exit 1.
- `kernel/text-var-assign`: `main io{var s="a"s=line()put s}`, stdin `b` LF; output `b` LF.

Compile-error tests:

- `kernel/text-err-arith`: `main io{put"a"+"b"}`; E0200 at `+`.
- `kernel/text-err-lt`: `main io{if"a"<"b"{}}`; E0200 at `<`.
- `kernel/text-err-reserved`: `main io{let line=1}`; E0300 at `line`.
- `kernel/text-err-if`: `main io{if line(){}}`; E0200 at `line()`.

Rewrites in the implementing PR: `kernel/kc-text-let` (RFC 0109) now a run test. Trap kind `memory` gets a test `kernel/text-memory`, with a program that reads lines until the region is full and prints nothing; stderr `trap: memory`.

## Open questions

- Word splitting (`split` or equivalent) is not part of this RFC.
- The size of the bump region is set by the implementation. The RFC fixes only the trap.

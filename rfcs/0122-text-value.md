---
alters_tests: true
status: accepted
votes:
  designer-prag: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: text-value
Amends: RFC 0109 (kernel-v47): rule T3 (text only as a put argument) and rule B5 (reserved names); RFC 0116 (records-variants): rule D4, for parameter and result types only; the kernel card in `spec/card.md`.
Depends on: RFC 0109, RFC 0116.

## Summary

`Text` becomes a type. A Text value is a byte sequence that a program can bind, pass, return, print with `put`, and compare with `==` and `!=`. No Text operation creates bytes, so no Text operation allocates. This RFC adds no keyword, no trap kind and no diagnostic code.

## Motivation

Of 180 first attempts, 58 stopped at E0001 (invalid byte or character). In those, the model wrote prose declining the task, and the quoted spans say the kernel has no text values to hold a line or a word. RFC 0109 T3 keeps text as a `put` argument only, so a program cannot name a word, compare one, or pass one to a function. This RFC removes that refusal for programs that hold, compare and print text.

It does not let a program read text. Input stays integer-only (RFC 0114), so a task that reads a line is still refused. That is a separate decision, listed under Open questions.

Expected change: the E0001 refusals whose span quotes "text values" should fall to zero for programs that do not read input.

## Design

Normative. Each rule binds implementers. These rules replace RFC 0109 T3.

X1. `Text` is a type name. A Text value is a sequence of bytes. A Text literal `"..."`, with the escapes of RFC 0109 unchanged, is an expression of type Text.

X2. A Text may be the type of a `let` or `var`, inferred from its initializer as Int is. It may be a parameter type (`name Text`) and the result type `R`. A `var` of type Text is assigned as any `var` is; the E0303 rule is unchanged.

X3. `==` and `!=` take two Text operands and yield Bool. They compare the bytes exactly. Any other operator on Text is E0200 at the operator token. That covers `<`, `<=`, `>`, `>=`, `+`, `-`, `*`, `/`, `%`, `and`, `or`, `not`, and unary `-`. A Text compared with an Int, or with a Bool, is E0200 at the `==` or `!=` token.

X4. `put e` with e of type Text writes the bytes of e, then LF. `put` of Int and of Bool is unchanged.

X5. Text is not a field type (RFC 0116 D4 keeps its E0100 rule for fields) and not an array element (`[Int]` only, RFC 0115).

X6. `Text` is added to the reserved names of RFC 0109 B5. Binding it as a name is E0300.

X7. Every Text value is a reference to a literal in the program's static data. No rule in this RFC creates bytes at run time, so a Text value is copied as a reference, and the compiler allocates nothing for it. Text values are immutable.

X8. A Text value has no default. A `var` or `let` of Text takes its initializer, as in X2.

## Alternatives

- **Status quo.** Text as a `put` argument only. Rejected: 58 first attempts refuse the task with prose.
- **Chosen.** `Text` as a type with `==`, `!=` and `put`, and no operation that creates bytes.
- **Concatenation with `+`.** Rejected. It creates bytes, so it needs an allocator decision first, and no finding names it. `put` twice prints two parts.
- **Ordering with `<`.** Rejected. No finding names it. RFC 0037 was superseded on its ordering premise and needs its own decision.
- **Text as a sequence of byte codes in `[Int]`.** Rejected. A comparison would need an index loop over codes, and no finding asks for one. The handle rules of RFC 0115 are for growable Int lists.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`.

| program | tokens | in force |
|---|---|---|
| `g(s Text)io{put s}main io{g("hi")}` | 16 | rejected: E0301 at `Text` |
| `main io{var w="ab" if w=="ab"{put 1}else{put 0}}` | 22 | rejected: Text only as a put argument |

Card, `Types:` line. Current: `Types: Int, Bool, declared. Text literal only as the whole argument of put.` = 18 tokens. Proposed: `Types: Int, Bool, Text, declared. Text: literal, let, var, parameter, result; == and != on two Text; put prints it.` = 33 tokens. The lexical line gains `Text` in its identifier and E0300 lists, about 2 tokens. The card grows by about 17 tokens and loses none. The card was 859 tokens before this change, so it stays far under its 2,000-token cap.

Core spec: rules X1 to X8 replace T3 and add a reserved name. The implementing PR counts the spec and must keep it under 12,000 tokens.

## Test plan

Run tests (new, under `conformance/text/`):
- `text/value-let-put`: `main io{let w="ab" put w}`. stdout `ab` LF, exit 0.
- `text/value-param`: `g(s Text)io{put s}main io{g("hi")}`. stdout `hi` LF, exit 0.
- `text/value-result`: `s Text{ret "x"}main io{put s()}`. stdout `x` LF, exit 0.
- `text/eq-true`: `main io{if "a"=="a"{put 1}else{put 0}}`. stdout `1` LF, exit 0.
- `text/eq-ne`: `main io{if "a"!="ab"{put 1}else{put 0}}`. stdout `1` LF, exit 0.
- `text/var-eq`: `main io{var w="ab" if w=="ab"{put 1}else{put 0}}`. stdout `1` LF, exit 0.

Compile-error tests (new):
- `text/err-lt`: `main io{if "a"<"b"{put 1}}`. E0200 at bytes 14 to 15 (the `<`), no fix.
- `text/err-plus`: `main io{put "a"+"b"}`. E0200 at bytes 15 to 16 (the `+`), no fix.
- `text/err-mix`: `main io{if "1"==1{put 1}}`. E0200 at bytes 14 to 16 (the `==`), no fix.
- `text/err-reserved`: `main io{let Text=1 put Text}`. E0300 at bytes 12 to 16 (the first `Text`).

Rewritten test (changed expectation, RFC 0116):
- `err-unknown-type`: source `f(t Text)io{}main io{}`. It expects E0301 today. Under X2 it is a run test with no stdout and exit 0.

## Open questions

- How a program reads a line of text from input. Not decided here; RFC 0114 gives integers only.
- Whether `put` of Bool needs a form. Not decided here.

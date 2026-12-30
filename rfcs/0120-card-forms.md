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
Slug: card-forms

## Summary

The kernel card in `spec/card.md` leaves out rules that the grammar (`spec/core/grammar.md`) and the kernel (RFC 0109) already settle. This RFC states them in the card: `else` is optional, a call may be an operand, a declaration may take parameters and a result, a result function must not end without `ret`, `put` and io calls need `io`, `fail` has no form, and a false `ex` is E0202. It adds no construct, token or error code. The card gets longer, and nothing else changes.

## Motivation

The open user issues ask the card to say these things: #1242, #1248, #1252, #1261, #1262, #1264, #1265, #1266, #1267 and #1268, ten of the twenty open issues. Each asks whether a form is allowed, and the card is silent on it. The grammar already decides each question: `[ "else" block ]` (grammar.md), `IDENT [ "(" [ args ] ")" ]` as a primary, `ret` as the last item of a block, `decl = IDENT [ "(" param ... ")" ] [ rtype ] [ "io" ] block { "ex" expr }`, and G1 (no separator). Conformance tests in force already check the rest: `kernel/kc-missing-ret` is E0201, `kernel/kc-effect` is E0400, `kernel/kc-example-trap` is E0202.

The findings give E0002 (177) and E0001 (97) as the top two codes. E0002 is the layout rule, which RFC 0119 (accepted, not yet built) relaxes. E0001 has no breakdown by character in the findings, so this RFC does not claim to fix it. The cause this RFC addresses is the card's silence on forms that the open issues show users asking about. The findings do not count these issues separately, so this RFC does not give a benchmark count for them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. The lexical section, the `Ex:` line and the `Any function` line are not touched here: RFC 0118 changes the last two, and RFC 0119 changes the layout line. The changes are additive or replace only the words named below.

1. In the `Stmts, no separator:` line, replace `if e{}else{}` with `if e{}[else{}]`.
2. Add this line after the `Stmts` line:

```
Call f() or f(a,...), as a statement or inside an expression: put sq(7), let r=fib(10).
```

3. At the end of the `Decl:` line, add: ` Example: sq(x Int)Int{ret x*x}. Declarations have no separator.`
4. Add these lines after the `Decl:` line:

```
Result R: a body that can end without ret is E0201.
put e, and a call to an io function, need io in the caller: E0400.
```

5. Replace the `Entry:` line with `Entry: main [io]. No parameters, no result; it may carry ex.`
6. Add these lines after the `Ex:` line:

```
A false or trapping ex: E0202.
fail: a keyword with no form. Any use is E0100.
```

No other line changes. The card text in full is the one the counter measured in Cost.

## Alternatives

- **Keep the card as it is.** Rejected: ten open issues ask for these rules, and each is a form the grammar accepts.
- **Remove `else` so every `if` has one form.** Rejected: `kernel/fn-bool-param` and `kernel/if-else-return` are in force and use both forms, and removing `else` would change the language.
- **Shorten the example in step 3.** Dropping the example saves 18 tokens. Kept: issue #1268 asks for a declaration with parameters and a result type, and the example is the cheapest way to show it.
- **Add a new keyword or sentinel for `fail` statements.** Rejected: `fail` is a keyword with no form in RFC 0109; giving it one is a language change that needs its own RFC.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 859 | 973 (+114) |
| Core spec | unchanged | unchanged |

The whole card is 2,841 bytes before and 3,210 bytes after, against a cap of 2,000 tokens.

Program costs do not change, because no construct changes. The examples this RFC cites count as follows: `sq(x Int)Int{ret x*x}main io{put sq(3)}` is 18 tokens; `main io{put 1}ex 1==1` is 12; `main io{fail}` is 5; `f(n Int)io{if n==0{put 1}}main io{f(0)f(1)}` is 26.

## Test plan

No construct is added, so the existing tests below cover the rules the card now states. Each is in force under RFC 0109.

- `kernel/fn-result-io` (run): `sq(x Int)Int io{put x ret x*x}main io{put sq(3)}`, stdout `3` LF `9`, exit 0. Covers a declaration with parameters and a result, and a call inside `put`.
- `kernel/fn-bool-param` (run): `pick(b Bool)Int{if b{ret 1}ret 2}main io{put pick(true)put pick(false)}`, stdout `1` LF `2`, exit 0. Covers `if` with no `else`.
- `kernel/kc-empty-params` (compile-error): `f()Int{}`, E0100 at bytes 2 to 3. Covers a declaration with empty parentheses.
- `kernel/kc-missing-ret` (compile-error): `f(n Int)Int{if n==0{ret 1}}main io{put f(0)}`, E0201 at bytes 26 to 27.
- `kernel/kc-effect` (compile-error): `f{put 1}main io{f()}`, E0400 at bytes 2 to 5.
- `kernel/kc-example-trap` (compile-error): `f Int{ret 1}ex 1/0==0 main io{put f()}`, E0202 at bytes 12 to 21.

Two new tests cover what no existing test does. Their `rfc:` line is the number this RFC is given when it is opened.

- `kernel/card-fail-stmt` (compile-error): `main io{fail}`, E0100 at bytes 8 to 12. Covers `fail` as a statement.
- `kernel/card-main-ex` (run): `main io{put 1}ex 1==1`, stdout `1`, exit 0. Covers `ex` on `main`.

## Open questions

1. Issues #1246 (whether `put` accepts a `Bool`) and #1260 (whether `ex` can name locals) are not answered by the grammar or RFC 0109. This RFC does not state them. A separate RFC needs the typing rule, or a check that the kernel already decides it.

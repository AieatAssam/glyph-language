---
status: accepted
votes:
  designer-min: approve
  designer-prag: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
# RFC draft: Calls as expressions

Class: language
Slug: call-expr

## Summary

A call `f(a,...)` to a function with a result type is an expression of that type. Its value is the value the function returns. A call to a function with no result type is not an expression. A call statement `f(a,...)` still runs the function, and its value, if any, is discarded.

## Motivation

The benchmark findings show 53 of 180 first attempts stopped by E0001 with a prose reply in place of a program (for example "I can't write this program in Glyph as the spec currently stands"). The spans do not name the missing construct. Open issue #1333 names one candidate: the card does not say a function call can be used inside an expression.

The grammar already allows it. `spec/core/grammar.md` `primary` contains `IDENT [ "(" [ args ] ")" ]`, and `grammar.peg` has `call_expr` in `primary`. The core spec gives that form no meaning: no rule says what type a call has, when it is evaluated, or what a call inside an expression may do. The card does not mention it. A model reading the card cannot tell whether `fib(n-1)+fib(n-2)` is written, so it works around the gap with temporary `var` statements or refuses. The workaround costs more tokens (see Cost). This RFC does not claim the 53 refusals are all this gap; it removes the one gap the findings and open issue #1333 point to.

## Design

Normative. Each rule binds implementers. `call` means `IDENT "(" [ args ] ")"` as written in `primary` of `grammar.md`.

1. **Type.** A `call` to a function with a result type `R` (`Int`, `Bool`, or a declared type) has type `R`. A `call` to a function with no result type has no type. Used where an expression is needed (an operand, an `args` item, the expression of `print`, `let`, `var`, `if`, `while`, `match`, `return`, an assignment, or an `example`), it is E0200 at the callee's `IDENT`.

2. **Arguments.** Each argument is an `expr` and must have the parameter's type, as for a call statement. A mismatch is E0200 at the argument, as the existing rule gives.

3. **Order.** The callee's arguments are evaluated left to right. A binary operator evaluates its left operand before its right. `and` and `or` evaluate the right operand only when the left does not decide the result. A call runs after its arguments are evaluated. A trap in any evaluation stops the run at once, as the kernel's trap rules give. The core spec does not state these points today; this rule states them.

4. **Effects.** A `call` to a function marked `io` is allowed only inside a function marked `io`, as for a call statement. Otherwise it is E0400, at the same span E0400 gives for a call statement. The rule for `example` is unchanged: an example calls no `io` function and no `input`.

5. **Statement form.** `IDENT "(" [ args ] ")"` as a statement calls the function and discards its result if it has one. This is not an error. A call statement to a function with no result is unchanged.

6. **Recursion.** A function may call itself through a `call` expression. The call depth limit of the kernel (TR2) applies unchanged.

7. **Grammar.** No production changes. `primary` already accepts the form, so no new coverage is needed.

8. **Diagnostics.** No new code. E0200 and E0400 are used as above.

## Alternatives

A. **Card only.** State the rule in `spec/card.md` and leave `spec/core` silent. Rejected: the core spec is normative, and two specs that do not say the same thing are the defect that open issues #1334 and #1337 record.

B. **Statement calls only, temporaries for values.** Keep the current meaning and tell models to bind each call with `var` first. Rejected: the sample below costs 45 tokens against 38, and it needs one extra statement per call, which is one more line where a model can break the layout or the `var` form.

C. **Allow calls to void functions in expressions, with value `()`.** Rejected: it adds a unit type, which is a second decision.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`.

- Recursive Fibonacci with a call in an expression: `fib(n Int)Int{if n<2{return n}return fib(n-1)+fib(n-2)}example fib(10)==55 main io{print fib(10)}`: 38 tokens under this RFC.
- The same program with temporaries, the form the card implies today: `fib(n Int)Int{if n<2{return n}var a=fib(n-1)var b=fib(n-2)return a+b}example fib(10)==55 main io{print fib(10)}`: 45 tokens.
- Card statement line, now: 48 tokens. With this RFC's sentence added (`Call f(a,...) is an e of f result type; void f in e: E0200. Stmt f(a) discards the value.`): 80 tokens, a change of +32. The card stays far under its 2,000-token cap.
- Core spec: rules 1 to 5 of this RFC add the new text; the implementing PR counts it and offsets it from `spec/core` as the constitution requires. No rule is removed by this RFC.

## Test plan

Run tests (new):
- `expr/call-value-run`: the 38-token Fibonacci program above; stdout `55` LF; exit 0.
- `expr/call-order-run`: `g(n Int)Int io{print n return n}main io{print g(1)+g(2)}`; stdout `1` LF `2` LF `3` LF; exit 0. Checks left-to-right evaluation.
- `expr/call-stmt-discard-run`: `g(n Int)Int{return n}main io{g(1)print 2}`; stdout `2` LF; exit 0. Checks rule 5.

Compile-error tests (new):
- `expr/call-void-e0200`: `f(n Int)io{print n}main io{print f(1)}`; E0200 at bytes 33 to 34 (the `f` in `main`), no fix.
- `expr/call-io-e0400`: `g(n Int)Int io{print n return n}h(n Int)Int{return g(n)}main io{print h(1)}`; E0400 at the callee name `g` inside `h`, with the span E0400 gives for a call statement, no fix.

The implementing PR confirms the two compile-error spans with the compiler before merging.

## Open questions

- Whether any existing conformance test expects a call inside an expression to be refused. The implementing PR checks, and if one does, it says so in its body. This RFC does not decide that.

Class: language
Slug: kernel-v47
Replaces: RFC 0105 (kernel-v46).
Amends: RFC 0104 (lexical-syntax-v6): its `decl` production and its rule G10 lose the `fail` mark. Its keyword set and every other rule stand.
Spellings: RFC 0113 (word-spelling) applies. The keywords are `while`, `return`, `example` and `print`, for `wh`, `ret`, `ex` and `put`.
Meaning of every form here is given by this RFC, RFC 0104 as amended, and RFC 0113. Diagnostic records follow `spec/core/diagnostic.md`. Codes are listed in `spec/errors.json`.

## Summary

The kernel is the smallest part of Glyph that runs a useful program: `Int` and `Bool`, bindings, functions with an optional result, the `io` mark, `if`, `while`, `return`, examples (`example`), and `print`. Statements take no separator. Text is printed only (T3). Any function may trap, and no mark in its signature says so (F7). A trap writes one line `trap: <kind>` and exits with status 1 (TR1).

Against RFC 0105 this RFC removes the `fail` mark, its check (F7) and its code (E0403).

The kernel card, which K1 puts at the top of `spec/card.md`:

```
# Card: kernel
Types: Int, Bool. Text literal only as the whole argument of print.
Stmts, no separator: let x=e | var x=e | x=e (var only) | f(a) | print e | if e{}else{} | while e{} | return [e] (last in a block).
Decl: name [(p T,...)] [R] [io] {block} [example e]. Params: name T. No parameters: no parentheses.
Ops low to high: or; and; == != < <= > >= (no chain); + -; * / %; unary - not.
Int: 64-bit. + - * unary - trap overflow; / % trap divide-by-zero; MIN/-1 traps overflow; MIN%-1 is 0.
Any function may trap. No mark says so.
print e: Int in decimal, or text bytes; then LF.
Entry: main [io]. No parameters, no result.
Example: example e after a decl; e is Bool; calls no io function.
Trap: stderr "trap: K" and LF, exit 1. K: overflow, divide-by-zero, stack-exhausted, step-exhausted.
```

The program that uses every form (`io`, `var`, `while`, `print`, an example, a call). It prints `1`, `4`, `9`:

```
sq(n Int)Int{return n*n}example sq(3)==9 main io{var i=1 while i<=3{print sq(i)i=i+1}}
```

## Motivation

- RFC 0105's `fail` mark costs one token on each trapping function. Its only checker, F7, polices the mark, and no rule that a caller, an example or an implementer follows reads it. Principle 3 applies: a mark that the body already shows, or that nearly every function would carry, tells a reader nothing. The rare function that cannot trap is unmarked as well, so there is one form. Principle 7 still holds, since a trap is a defined outcome (TR1).
- `io` stays. Rules F2 and EX2 decide a call from the callee's signature alone (principle 2). Inferring `io` from the body would make every caller read the callee's body.
- The kernel cannot read standard input. A later RFC adds that. This RFC neither adds an input form nor reserves a name for one.

## Grammar

Normative. `IDENT`, `INT`, `TEXT` and `EOF` are token kinds. `"Int"` and `"Bool"` are `IDENT` tokens with that text. `[ a ]` is zero or one, `{ a }` is zero or more. Keyword and punctuation tokens are those of RFC 0104 rules 7 and 10, with the spellings of RFC 0113.

```
program  = { decl } EOF
decl     = IDENT [ "(" param { "," param } ")" ] [ rtype ] [ "io" ] block { "example" expr }
param    = IDENT ptype
ptype    = "Int" | "Bool"
rtype    = "Int" | "Bool"
block    = "{" { stmt } [ "return" [ expr ] ] "}"
stmt     = "let" IDENT "=" expr
         | "var" IDENT "=" expr
         | IDENT "=" expr
         | IDENT "(" [ args ] ")"
         | "print" expr
         | "if" expr block [ "else" block ]
         | "while" expr block
args     = expr { "," expr }
expr     = and_expr { "or" and_expr }
and_expr = cmp_expr { "and" cmp_expr }
cmp_expr = add_expr [ cmp_op add_expr ]
cmp_op   = "==" | "!=" | "<" | "<=" | ">" | ">="
add_expr = mul_expr { ( "+" | "-" ) mul_expr }
mul_expr = unary { ( "*" | "/" | "%" ) unary }
unary    = ( "-" | "not" ) unary | primary
primary  = INT | TEXT | "true" | "false" | IDENT [ "(" [ args ] ")" ] | "(" expr ")"
```

Rules:

L1. The grammar above is the whole kernel syntax. A `fail` where a mark, a block or an `example` is expected is E0100 at it (RFC 0104 G3, G10). The marks come in this order: result type, then `io`. So `f io Int{}` is E0100 at `Int`.

L2. A statement starts with `let`, `var`, `print`, `if`, `while` or a name. `return` is not a statement; it is the last item of a block, so after `return [expr]` only `}` may follow (RFC 0104 G2). So `print a print b` is two statements, and in `print a-1` the `-` is binary. Any other token where a statement may start is E0100 at it.

L3. At top level a declaration starts with a name. `fn main io{}` is E0100 at `main` (RFC 0104 G12). A declaration name, parameter name, or the name after `let` or `var` that is a keyword is E0003 at the keyword (RFC 0104 G3).

L4. `put`, `wh`, `ret` and `ex` are ordinary names (RFC 0113 W1). `while`, `return`, `example`, `print`, `fail` and the other keywords of RFC 0104 rule 7 are keywords.

L5. In an expression, `if`, `while`, `return`, `let`, `var`, `print`, `example`, `io` and `fail` are E0100 at the keyword (RFC 0104 G8).

L6. A parameter list is not empty. `f()Int{}` is E0100 at `)` (G9). A declaration with no parameters has no parentheses. `f{}` declares one.

L7. `else` is followed by a block. `else if` is E0100 at `if` (G7). A binding has no annotation: `let a Int=1` is E0100 at `Int` (G11). In a type position, any token other than `Int` or `Bool` is E0100 at it (G4): `f(t Text)io{}` is E0100 at `Text`.

### Types

T1. `Int` is a signed 64-bit two's complement integer. A literal above 9223372036854775807 is E0500 (RFC 0104 rule 8), including after unary `-`. The minimum is written `-9223372036854775807-1`.

T2. `Bool` is `true` or `false`.

T3. A text literal is valid only as the whole argument of `print`, with no parentheses around it: `print"a"`. Anywhere else (`let t="a"`, `print("a")`, `f("a")`, `1=="a"`) it is E0200 at the literal, and the expression has type `?` (E8). `Text` is not a type: in a type position it is E0100 at the name, and as a value it is E0301.

T4. No implicit conversions. No unit type.

T5. A call to a function with no result is a statement only. Used as a value it is E0200 at the call, and the value has type `?`.

T6. `Int` and `Bool` used as values are E0301 at the name.

### Expressions

Precedence, loosest first: `or`; `and`; `==` `!=` `<` `<=` `>` `>=`; `+` `-`; `*` `/` `%`; unary `-` `not`; then call, literal, name, and `( expr )`. Binary operators are left-associative. Comparisons do not chain: `1<2<3` is E0100 at the second `<` (RFC 0104 G6). `not` binds tighter than `and`, so `not a==b` is `(not a)==b`.

E1. `+`, `-` and `*` on `Int` give the exact result if it fits in 64 bits, else they trap `overflow`. Unary `-` on the minimum traps `overflow`.

E2. `/` and `%` truncate toward zero. `%` takes the sign of its left operand, so `-7%3` is `-1`. A zero divisor traps `divide-by-zero`. `MIN/-1` traps `overflow`. `MIN%-1` is `0` and does not trap.

E3. `==` and `!=` take two `Int` or two `Bool`. `<`, `<=`, `>` and `>=` take two `Int`. `and`, `or` and `not` take `Bool`. `+ - * / %` and unary `-` take `Int`. Any other operand type is E0200 at the operator. `Text` has no equality.

E4. `and` and `or` short-circuit.

E5. The condition of `if` and `while` is `Bool`, else E0200 at the condition.

E6. A call's argument count and types must match its parameters. A type error is E0200 at the argument; a count error is E0200 at the callee name.

E7. Evaluation is left to right: the left operand before the right; call arguments in order, then the call.

E8. **Recovery.** A failed expression takes its operator's or callee's result type, or `?`, with no further diagnostic.

E9. **Spans.** An operator error (E3) is at the operator. A condition error is at the condition; an argument error, at the argument.

### Bindings

B1. `let NAME=expr` is immutable. `var NAME=expr` is mutable. The binding has the type of `expr`.

B2. Assignment `NAME=expr` needs a `var`. Assigning to a `let` or a parameter is E0303 at the name. An unknown name is E0301. A type mismatch is E0200 at the expression.

B3. A binding is visible from its declaration to the end of its block. Use before declaration is E0301 at the name.

B4. Parameters are declared in the body block, in order, as if by a `let` at its start. A `let` of a parameter's name in the body, or a second parameter with the same name, is E0300 at the new name.

B5. An inner block may declare a name that an outer block declares. A binding or parameter may not take a function name, or one of `Byte`, `byte` and `int`: E0300 at the new name. A keyword as a binding name is E0003 (L3).

### Functions

F1. A declaration is as in the grammar, where `R` is `Int` or `Bool`. `f()` is never a declaration (RFC 0104 G9).

F2. A function without `io` may not call an `io` function or use `print`. Either is E0400 at the callee name, or at `print`. An example may call neither (EX2).

F3. A block *returns* if its last item is `return`, or if its last item is an `if` with an `else` whose two blocks both return. A `while` never returns. A function with a result clause whose body does not return is E0201 at the closing `}` of the body.

F4. `return e` needs a result clause and an `e` of its type. A mismatch, or a value returned from a function with no result, is E0200 at `e`. `return` with no expression in a function with a result clause is E0200 at `return`. A bare `return` in a function with no result leaves it at once (C2).

F5. Recursion is allowed. Termination is not checked. A run ends by a return from `main` or by a trap (TR1).

F6. Function names are unique in the file: a second declaration of a name is E0300 at its name. A function named by a keyword is E0003 (L3). Declaration order does not matter. A function name used as a value is E0301.

F7. **Traps.** Any function may trap (TR1). A declaration carries no mark for this, and there is no rule about it.

C0. **Ordering.** Example evaluation (EX3) runs only when no other error is reported.

### Entry point and output

M1. A program has exactly one `main` with no parameters and no result. It may have `io`. Missing is E0302 at the end-of-file token. A second `main` is E0300 at its name. A `main` with a parameter or result is E0200 at the name `main`.

P1. `print e` is a statement with the effect `io`. `e` is one expression of type `Int`, or a text literal (T3). Any other type, including `Bool`, is E0200 at `e`. `print` takes exactly one expression: `print 1 2` is E0100 at `2`, and `print(1,2)` is E0100 at `,`.

P2. `print` of an `Int` writes decimal with a leading `-` if negative, then LF. Of a text literal it writes the decoded bytes (RFC 0104 rule 9), then LF. Output is WASI `fd_write` to standard output. Each `print` finishes before the next statement.

### Conditionals, loops and examples

C1. `if e block [else block]`.

C2. `while e block`. There is no `break` or `continue`. A function with a result leaves early with `return e`. A function with no result, `main` included, leaves early with bare `return`. Either may sit in an `if` or `while` body, since a block's `return` is its last item.

EX1. `example e` follows a declaration's closing `}` or another of its examples. Any other `example` is E0100 at it (RFC 0104 G5).

EX2. `e` must be `Bool`, else E0200 at `e`. It may call only functions without `io`. Calling an `io` function is E0400 at the callee name.

EX3. `glyphc check`, `build` and `run` each evaluate every example, when C0 finds no error, at depth 0 with a new loop counter. `true` passes. `false`, or a trap, is E0202 from `example` to the end of `e`.

### Traps

TR1. A trap writes one line to standard error, `trap: <kind>`, then LF, and exits with status 1 through WASI `proc_exit`. The line is plain text, and the run writes nothing else to standard error. Output written before the trap stays written. The kinds are `overflow` (E1, E2), `divide-by-zero` (E2), `stack-exhausted` (TR2) and `step-exhausted` (TR3). No diagnostic RFC in force defines a trap line; this rule defines it, and it matches the card.

TR2. `main` is at depth 1. An example's expression is at depth 0. A call that would make the depth 10001 traps `stack-exhausted`, checked at each function entry.

TR3. Each call frame has its own loop counter, starting at 0. Each evaluation of a `while` condition in that frame's body adds 1. Before an addition would exceed 10000000, the run traps `step-exhausted`.

### Stable addresses

A1. A declaration is addressed as `<file>::<name>`, with `<file>` repo-relative. An example is `<file>::<name>#<n>`, with `<n>` counting from 1 in source order among that function's examples.

### Card

K1. The implementing PR puts the kernel card from the Summary at the top of `spec/card.md`.

### Diagnostics

Records follow `spec/core/diagnostic.md`. The codes below are restated in full. E0200 to E0500 are not yet in `spec/errors.json`; the first PR that emits each adds it there, with a message and a meaning.

| Code | Meaning and rules | Span |
| --- | --- | --- |
| E0001, E0002, E0005, E0006, E0100 | lexical and syntax, as RFC 0104 defines them | per RFC 0104 |
| E0003 | keyword where a name is required (L3, L4; RFC 0104 G3) | the keyword |
| E0200 | type mismatch (E3 to E6, B2, F4, EX2, M1, P1, T3, T5) | per E9, or the literal |
| E0201 | result clause, body does not return (F3) | the closing `}` |
| E0202 | example false or traps (EX3) | `example` to end of `e` |
| E0300 | duplicate or reserved name (B4, B5, F6, M1) | the new name |
| E0301 | unknown name, or a type or function name used as a value | the name |
| E0302 | no `main` (M1) | end-of-file token |
| E0303 | assignment to a `let` or a parameter (B2) | the target name |
| E0400 | `io` call or `print` from a function without `io`, or from an example (F2, EX2) | the callee name, or `print` |
| E0500 | integer literal above the `Int` range (T1) | the literal |

E0403 is retired. No rule of this RFC emits it, and it is not reused.

## Alternatives

- **Keep the `fail` mark (RFC 0105, RFC 0104 G10).** Rejected. It costs one token on each trapping function (Cost), and its only checker polices the mark and no caller's rule.
- **Mark only the functions that cannot trap.** Rejected. A second mark needs a rule that checks it, and the reader gains nothing a rule uses.
- **Infer `io` from the body.** Rejected. Then F2 and EX2 need the callee's body, not its signature (principle 2).
- **Trap as one JSON line with status 3 (RFC 0050, RFC 0103).** Rejected. It gives standard error a second format, and it costs more tokens per trap.
- **Infer the result type from `return`.** Rejected. A mutually recursive pair with no result clause would need its types solved together.

## Cost

Measured with `sbx python3 -m tools.check.tokens --text` on the programs in canonical layout, as written in this RFC.

| Snippet | Tokens |
| --- | --- |
| sample (Summary) | 35 |
| sample with `fail` on `sq` and on `main` (same spellings) | 37 |
| kernel card (K1) | 251 |

- Each `fail` mark costs one token. This RFC removes every one of them; the sample pair shows the difference.
- The card is 251 tokens, under the 2,000 cap. It loses the `fail` mark and gains "Any function may trap. No mark says so."
- The core spec is capped at 12,000 tokens, checked by the merge bot. Its total is not measured here. The change to it is the removal of the `fail` production and of F7, and the addition of TR1's trap line and F7's sentence.
- Removed relative to RFC 0105: the `fail` mark, rule F7, code E0403.

## Test plan

Conformance tests live in `conformance/kernel/`. Test ids are `kernel/<name>`. Every program is in canonical layout (RFC 0104 rule 4): one line, no separator, no comments. A run test expects exit 0 and the stated stdout. A trap test expects exit 1 and the stated stderr line. A compile-error test expects one record with the stated code and span (RFC 0004 section 7). "Error at" names the token the span covers.

Run tests (status 0; stdout as stated):

| Test | Program | Stdout |
| --- | --- | --- |
| `put-one` | `main io{print 1}` | `1` |
| `print-int` | `main io{print 0 print-7 print 9223372036854775807}` | `0`, `-7`, `9223372036854775807` |
| `int-min` | `main io{print-9223372036854775807-1}` | `-9223372036854775808` |
| `put-text` | `main io{print"a\"b\"\\"}` | `a"b"\` |
| `let-var` | `main io{let a=1 var b=2 b=b+a print b}` | `3` |
| `bool-ops` | `main io{if 1<2 and not false{print 1}else{print 2}}` | `1` |
| `short-circuit` | `side Bool io{print 9 return true}` and `main io{if false and side(){print 1}if true or side(){print 2}}` | `2` |
| `cmp-ordering` | `main io{if 2>1{print 1}if 2>=2{print 2}if 1<=2{print 3}if 1>=2{print 9}}` | `1`, `2`, `3` |
| `arith` | `main io{print 7/-2 print-7%3 print 2*3+4*5 print-3+1 print 3*(1+2)}` | `-3`, `-1`, `26`, `-2`, `9` |
| `neg-paren` | `main io{print-((4))}` | `-4` |
| `min-mod` | `main io{let m=-9223372036854775807-1 print m%-1}` | `0` |
| `digit-sum` | `main io{var n=1204 var s=0 while 0<n{s=s+n%10 n=n/10}print s}` | `7` |
| `fn-call` | `add(a Int,b Int)Int{return a+b}` and `main io{print add(2,3)}` | `5` |
| `fn-result-io` | `sq(x Int)Int io{print x return x*x}` and `main io{print sq(3)}` | `3`, `9` |
| `fn-bool-param` | `pick(b Bool)Int{if b{return 1}return 2}` and `main io{print pick(true)print pick(false)}` | `1`, `2` |
| `fn-io` | `say(x Int)io{print x}` and `main io{say(4)}` | `4` |
| `fn-void` | `f{}` and `main io{f()}` | none |
| `fn-recursion` | `fact(n Int)Int{if n<=1{return 1}return n*fact(n-1)}` and `main io{print fact(10)}` | `3628800` |
| `if-else-return` | `f(n Int)Int{if n==0{return 1}else{return 2}}` and `main io{print f(0)print f(1)}` | `1`, `2` |
| `ret-bare` | `g(n Int)io{if n==0{return}print n}` and `main io{g(0)g(1)}` | `1` |
| `shadow` | `main io{let a=1 if true{let a=2 print a}print a}` | `2`, `1` |
| `example-ok` | `double(x Int)Int{return x*2}example double(3)==6 example not false` and `main io{print double(4)}` | `8` |
| `sample` | the Summary's sample program | `1`, `4`, `9` |

Trap tests (exit 1; the stated stdout; the stated stderr line):

| Test | Program | Stdout | Stderr |
| --- | --- | --- | --- |
| `trap-overflow` | `main io{print 4611686018427387904*2}` | none | `trap: overflow` |
| `trap-add` | `main io{print 9223372036854775807+1}` | none | `trap: overflow` |
| `trap-min` | `main io{let m=-9223372036854775807-1 print m/-1}` | none | `trap: overflow` |
| `trap-div` | `main io{print 1/0}` | none | `trap: divide-by-zero` |
| `trap-pure` | `f(n Int)Int{return 4611686018427387904*n}` and `main io{print f(2)}` | none | `trap: overflow` |
| `trap-stack` | `f(n Int)Int{return f(n)}` and `main io{print f(1)}` | none | `trap: stack-exhausted` |
| `trap-step` | `main io{print 1 while true{}}` | `1` | `trap: step-exhausted` |

Compile-error tests (one error each; the record is the code and the span named):

| Test | Program | Error at | Code |
| --- | --- | --- | --- |
| `kc-text-let` | `main io{let t="x"}` | the `"x"` | E0200 |
| `kc-text-cmp` | `main io{if 1==true{}}` | the `==` | E0200 |
| `kc-put-paren` | `main io{print("a")}` | the `"a"` | E0200 |
| `kc-put-bool` | `main io{print true}` | the `true` | E0200 |
| `kc-put-comma` | `main io{print(1,2)}` | the `,` | E0100 |
| `kc-type` | `main io{if 1{}}` | the `1` | E0200 |
| `kc-bool-op` | `main io{let a=1 and true}` | the `and` | E0200 |
| `kc-arity` | `add(a Int,b Int)Int{return a+b}` and `main io{print add(1)}` | the `add` of the call | E0200 |
| `kc-void-value` | `f{}` and `main io{let x=f()}` | the call `f()` | E0200 |
| `kc-ret-value` | `f io{return 1}` and `main io{f()}` | the `1` | E0200 |
| `kc-assign-type` | `main io{var a=1 a=true}` | the `true` | E0200 |
| `kc-example-type` | `f Int{return 1}example 1 main io{print f()}` | the `1` after `example` | E0200 |
| `kc-main-sig` | `main(n Int)io{}` | the `main` | E0200 |
| `kc-ret-bare` | `f Int io{return}` and `main io{print f()}` | the `return` | E0200 |
| `kc-fn-word` | `fn main io{}` | the `main` | E0100 |
| `kc-fail-after-io` | `main io fail{print 1}` | the `fail` | E0100 |
| `kc-fail-after-name` | `main fail{}` | the `fail` | E0100 |
| `kc-int-max` | `main io{print 9223372036854775808}` | the literal | E0500 |
| `kc-int-min` | `main io{print-9223372036854775808}` | the literal | E0500 |
| `kc-missing-ret` | `f(n Int)Int{if n==0{return 1}}` and `main io{print f(0)}` | the closing `}` of `f` | E0201 |
| `kc-if-else-partial` | `f(n Int)Int io{if n==0{return 1}else{print 2}}` and `main io{print f(0)}` | the closing `}` of `f` | E0201 |
| `kc-wh-return` | `f Int{while false{return 1}}` and `main io{print f()}` | the closing `}` of `f` | E0201 |
| `kc-example` | `f Int{return 1}example 1==2 main io{print f()}` | `example 1==2` | E0202 |
| `kc-example-trap` | `f Int{return 1}example 1/0==0 main io{print f()}` | `example 1/0==0` | E0202 |
| `kc-example-budget` | `spin Int{while true{}return 0}example spin()==0 main io{}` | `example spin()==0` | E0202 |
| `kc-example-stack` | `f(n Int)Bool{return f(n)}example f(1)main io{}` | `example f(1)` | E0202 |
| `kc-dup` | `add Int{return 1}add Int{return 2}main io{}` | the second `add` | E0300 |
| `kc-dup-main` | `main io{}main io{}` | the second `main` | E0300 |
| `kc-dup-param` | `f(a Int)Int{let a=1 return a}` and `main io{print f(1)}` | the `a` of `let a` | E0300 |
| `kc-dup-param-2` | `f(a Int,a Int)io{}` and `main io{f(1,1)}` | the second `a` | E0300 |
| `kc-reserved-int` | `main io{let Int=1}` | the `Int` | E0300 |
| `kc-reserved-byte` | `main io{let byte=1}` | the `byte` | E0300 |
| `kc-reserved-put` | `main io{let print=1}` | the `print` | E0003 |
| `kc-reserved-fail` | `main io{let fail=1}` | the `fail` | E0003 |
| `kc-fn-put` | `print Int{return 1}main io{}` | the `print` | E0003 |
| `kc-unknown` | `main io{print zz}` | the `zz` | E0301 |
| `kc-use-before` | `main io{print a let a=1}` | the first `a` | E0301 |
| `kc-type-value` | `main io{print Int}` | the `Int` | E0301 |
| `kc-fn-value` | `add(a Int,b Int)Int{return a+b}` and `main io{let f=add}` | the `add` | E0301 |
| `kc-no-main` | `f{}` | the end-of-file token (offset 3) | E0302 |
| `kc-assign-let` | `main io{let a=1 a=2}` | the `a` of `a=2` | E0303 |
| `kc-assign-param` | `f(n Int)io{n=2}` and `main io{f(1)}` | the `n` of `n=2` | E0303 |
| `kc-effect` | `f{print 1}` and `main io{f()}` | the `print` | E0400 |
| `kc-effect-call` | `g io{}f{g()}` and `main io{f()}` | the `g` | E0400 |
| `kc-effect-example` | `say Int io{return 1}example say()==1 main io{print say()}` | the `say` in the example | E0400 |

Coverage. Every production of the Grammar section is reached by a `kernel/` test or by an RFC 0104 test. The `decl` production without `fail` is reached by `kc-fail-after-io` and `kc-fail-after-name`.

Retirement and changes to other tests:

- `kernel/print-one` names RFC 0020 and uses `fn`. This RFC does not supersede RFC 0020, so this RFC retires nothing; the test stays until a rule that names RFC 0020 as superseded retires it.
- RFC 0104's test programs that carry a `fail` mark on a declaration are written without it by the lexical implementing PR. `lex/v6-fail-mark` (`main io fail{print 1+1}`) expects E0100 at the `fail` (bytes 8 to 12). `lex/kw-fail` is unchanged: `fail` stays a keyword.

## Open questions

1. **Standard input.** The kernel has no input form. A later RFC adds one. This RFC neither adds nor reserves a name for it.
2. **TR3 limit.** The 10000000 steps are per call frame and do not bound a run's total work.
3. **Text type.** Staged for the standard library RFC.
4. **Codes E0200 to E0500 not in `spec/errors.json`.** The first PR that emits each adds it there (RFC 0004 section 7).

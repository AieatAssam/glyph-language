---
status: accepted
votes:
  designer-min: approve
  designer-safe: approve
  impl-1: approve
  tester: approve
  user-1: approve
  user-2: approve
---
# RFC: Lexical structure and core syntax

Class: language
Slug: lexical-syntax-v6
Replaces: RFC 0048 (lexical-syntax-v4).
Includes: RFC 0113 (word spelling: `while`, `return`, `example`, `print`) and RFC 0109 (no `fail` mark). Their decisions are restated in this text.
Amends: RFC 0004 (expected results of `diag/fix-present` and `diag/record-shape`, Design section "Expected results"); RFC 0014 (its rules 3, 5, 7, 8, 13 to 15, as restated here); RFC 0050 (its `diag/record-shape` line, E0100 at bytes 4 to 7, is replaced).
Meaning of every form here is given by `kernel-v47` (RFC 0109). Diagnostic records follow `spec/core/diagnostic.md`. Codes are listed in `spec/errors.json`.

## Summary

This RFC fixes how a Glyph source file becomes tokens and how tokens form a program. A program is one canonical line of tokens, with one spelling for each construct: no separators, no comments, and no line feed outside a text literal. The top level holds only declarations. A parameter is `n Int`, a result follows the `)` as `)Int`, and a declaration with no parameters has no parentheses: `main io{...}`. Text is printed with `print`. The keywords are the fifteen words listed in rule 7. Declarations have no `fail` mark.

## Motivation

Models write Glyph and need one way to write each construct. Every optional form, separator and layout choice costs tokens and is a place to make an error. The owner measured the base program at 94 tokens. Dropping `;` takes it to 90, and `print x` in place of `put x` keeps it at 88 by the owner's count.

## Design

Normative. "Must" and "is" bind implementers. A *character* is a Unicode scalar value. A *byte* is an 8-bit value. A *word character* is an ASCII letter, an ASCII digit or `_`. A *word token* is a token whose last character is a word character.

### Lexical rules

1. **Source text.** A source file must be valid UTF-8. Invalid UTF-8 is E0001 at the first invalid byte. A byte order mark (U+FEFF) is E0001 wherever it appears.

2. **Control characters.** U+0000 to U+001F and U+007F are E0001 wherever they appear, except LF (U+000A), which rules 3, 4 and 9 govern. This includes the tab (U+0009) and the CR (U+000D).

3. **Line end.** LF is not a token. Outside a text literal it is part of a gap, and rule 4 makes it E0002. Inside a text literal it is content (rule 9). A CR is E0001 (rule 2).

4. **Layout.** A *gap* is the text between two adjacent tokens, outside text literals. The text before the first token and after the last token is also a gap. The *canonical gap* is one space (U+0020) if the last character of the token before the gap and the first character of the token after it are both word characters, and nothing otherwise. The canonical gap before the first token and after the last token is nothing. Each gap is checked in this order:
   - (a) a control character in it (rule 2) is E0001 at the first such character;
   - (b) otherwise, a gap that is not the canonical gap is E0002, with the gap as span and the canonical gap as the fix replacement. Where a space is missing between two word tokens, the span is zero-length at the point between them.

   The canonical form of a program is one line, with no indentation, no trailing LF and no other whitespace. Examples: `return n` (one space); `if n<2{` (none); `print (1)` is E0002 at the space after `print`; `main io{`, LF, `print 1}` is E0002 at the LF.

5. **Comments.** There are none. `/` is always the division token. `//` is two `/` tokens, and the grammar rejects it (E0100).

6. **Identifiers.** An identifier is one ASCII letter or `_`, followed by zero or more ASCII letters, digits or `_`. Identifiers are case-sensitive. A non-ASCII character outside a text literal is E0001 at that character. `Int`, `Bool`, `fn`, `wh`, `ret`, `ex` and `put` are identifiers.

7. **Keywords.** Exactly fifteen words are keywords, all lowercase:

   `let var if else while return true false and or not example io print fail`

   Each keyword lexes as its own token kind, never as an identifier. `fail` is reserved and no rule of the grammar accepts it (G3, G8, G10). No other word is reserved.

8. **Integer literals.** A decimal integer is `0`, or a digit from `1` to `9` followed by zero or more digits. It has no sign and no underscore. A literal with a leading zero (`007`, `00`) is E0006 at the literal. Its fix replaces the literal with its digits without leading zeros, keeping one digit: `007` becomes `7`, `00` becomes `0`. The value must be at most 9223372036854775807. A larger literal is E0500, reported by the checker. The check applies to the literal alone, before any unary `-`.

9. **Text literals.** A text literal starts with `"` and ends at the next `"`. Between the quotes are any valid UTF-8 characters except `"`, `\`, and the characters rule 2 forbids; a raw LF is allowed. The escapes are `\"` (quote) and `\\` (backslash). Any other `\` sequence is E0005 at the backslash and the character after it. If the file ends before the closing quote, the error is E0005 at the span from the opening quote to the end of the file. The value of the token is its UTF-8 bytes after escapes; a raw LF is byte 0x0A.

10. **Punctuation and operators.** The tokens are exactly these seventeen: `( ) { } , = == != < <= > >= + - * / %`. The lexer takes the longest listed token that starts at the current character, reading at most one character ahead. So `==`, `!=`, `<=` and `>=` are each one token. `=>` is `=` then `>`. `->` is `-` then `>`.

11. **Other characters.** Every printable ASCII character not covered by rules 5 to 10 is E0001 at that character. This includes `:`, `;`, `[`, `]`, `.`, `!` not followed by `=`, `#`, `'`, `?`, `@`, `$`, `^`, `&`, `|`, `~`, `` ` ``, and `\` outside a text literal.

12. **Token kinds.** Each keyword and each punctuation token has its own kind. The other kinds are `IDENT`, `INT`, `TEXT` and `EOF`.

13. **Lexical errors stop compilation.** The lexer reports the first lexical error (E0001, E0002, E0005 or E0006) and emits no tokens after it. No later diagnostic is reported.

14. **Syntax errors stop parsing.** The parser reports the first syntax error (E0003 or E0100) and no later diagnostic.

### Grammar

Normative. `"x"` is a keyword or punctuation token. `IDENT`, `INT`, `TEXT` and `EOF` are token kinds. `[ a ]` is zero or one, `{ a }` is zero or more, `|` separates alternatives. `"Int"` and `"Bool"` mean an `IDENT` token with that text. A program is one `program`.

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

The grammar needs one token of lookahead. No statement starts with `(`, a unary operator or a binary operator, and no expression continues with a statement's first token (a name, `let`, `var`, `print`, `if` or `while`). So statements and declarations follow one another with no separator. `return` ends a block: it is the last item, so no statement can follow it.

Syntax rules. Each names the token that carries E0100 or E0003.

G1. Statements and declarations have no separator. The parser never sees a gap: rule 4 checks gaps first.

G2. `return` ends its block. After `return [expr]`, any token other than `}` is E0100 at that token. So `{return print 1}` is E0100 at `print`, and `{return x=1}` is E0100 at `=`.

G3. A keyword where the grammar needs an `IDENT` is E0003 at the keyword. An `IDENT` is needed for a declaration name, a parameter name, and the name after `let` or `var`. Any other keyword the grammar does not accept at a position is E0100 at it. At the start of a statement, a keyword other than `let`, `var`, `print`, `if`, `while` or `return` is E0100.

G4. `ptype` and `rtype` are the words `Int` and `Bool`. Any other token in those positions is E0100 at it. So `f(t Text)io{}` is E0100 at `Text`.

G5. `example` is accepted only directly after a declaration's block, or after another `example` of the same declaration. Any other `example` is E0100 at it.

G6. Comparisons do not chain. After one `cmp_expr`, a second comparison operator is E0100 at it. So `1<2<3` is E0100 at the second `<`.

G7. `else` is followed by a block. `else if` is E0100 at `if`.

G8. `if`, `while`, `return`, `let`, `var`, `print`, `example`, `io` and `fail` are not expressions. In an expression position each is E0100 at the keyword.

G9. A parameter list is not empty. `f()Int{}` is E0100 at `)`. A declaration with no parameters has no parentheses, so its name is followed by its result type, `io` or `{`.

G10. The marks come in this order: result type, then `io`. `f io Int{}` is E0100 at `Int`. `fail` is not a mark: `f fail io{}` is E0100 at `fail`.

G11. A binding has no type annotation. `let a Int=1` is E0100 at `Int`.

G12. `fn` is an identifier, so `fn main io{}` is E0100 at `main`. A declaration name must be followed by `(`, a type, `io` or `{`.

G13. At end of file, if the grammar needs more tokens, the error is E0100 at `EOF`.

### Diagnostics

| Code | Block | Meaning | Span | Fix | Rules |
| --- | --- | --- | --- | --- | --- |
| E0001 | lexical | Invalid byte or character: invalid UTF-8, byte order mark, control character other than LF outside a text literal, non-ASCII outside text, or printable ASCII outside the token set | The character | none | 1, 2, 4a, 6, 11 |
| E0002 | lexical | Non-canonical layout: a gap that is not the canonical gap (extra space, line end where none belongs, missing space between word tokens, leading or trailing whitespace) | The gap; zero-length where a space is missing | Replace the gap with the canonical gap | 3, 4b |
| E0003 | lexical | Keyword where an `IDENT` is required. Reported by the parser | The keyword | none | 7, G3 |
| E0005 | lexical | Malformed text literal | See rule 9 | none | 9 |
| E0006 | lexical | Integer literal with a leading zero | The literal | Replace the literal with its digits without leading zeros | 8 |
| E0100 | syntax | Unexpected token: the grammar does not accept this token at this position | The token; at end of file, the `EOF` token | none | 5, 10, 14, G1 to G13 |
| E0500 | limits | Integer literal above 9223372036854775807. Reported by the checker | The literal | none | 8 |

Codes not in this table are not used by this RFC. The first PR that emits E0002 or E0003 adds its code and meaning to `spec/errors.json`.

Expected results. Per RFC 0004's test format, the following replace the expectations named in the Amends line. `007` gives E0006 at bytes 0 to 3, with fix `{"span":{"start":0,"end":3},"replacement":"7"}`. For `let let=1` as a whole program, the first `let` is in the declaration-name position, so E0003 is at bytes 0 to 3. This matches RFC 0014's `lex/ident-keyword` and RFC 0004's `diag/record-shape`. It replaces the E0100 at bytes 4 to 7 in RFC 0050's `diag/record-shape` line, which this grammar does not produce.

## Alternatives

- **Keep `;` between statements (RFC 0048).** Rejected. It costs one token per statement boundary. The one ambiguity it solved, `return` followed by a statement, is solved by G2.
- **Keep `fn` at the top level (RFC 0048).** Rejected. Every top-level item is a declaration, so `fn` adds a token and no information.
- **Parameter `n:Int` and result `):Int` (RFC 0048 and RFC 0103).** Rejected. `:` is a token the grammar does not need (rule 11), so each form costs one more token than `n Int` and `)Int`.
- **`main()` for a declaration with no parameters (RFC 0103).** Rejected. The two parentheses carry no information, and G9 makes an empty list an error.
- **Two-line programs (RFC 0103).** Rejected. Rule 4 gives one canonical layout, and a second line is a second spelling of the same program.
- **Short spellings `wh`, `ret`, `ex`, `put`.** Rejected by RFC 0113, which measured the long words at equal or lower cost and chose them because models write them.
- **The `fail` mark (RFC 0105).** Rejected by RFC 0109. It costs one token per trapping function, and its only check was against the function's own body.
- **Free layout (RFC 0048).** Rejected. Two programs with the same tokens would differ in layout, which gives two spellings (principle 1).
- **Report non-canonical layout as E0100.** Rejected. The token sequence is valid, so E0100 would point at a valid token. A layout code with a fix gives the model the exact edit (principle 4).
- **Keep the `\n` escape and reject raw LF.** Rejected. The escape costs one token more than a raw LF inside text, and a raw LF is content, not layout, inside a text literal.
- **Keep `//` comments, or allow notes in programs.** Rejected. Comments cost tokens, the compiler ignores them, and no program needs a note.
- **Leading zero as E0001 (RFC 0004 `diag/fix-present`).** Rejected. `007` is made of valid characters, so E0001 is the wrong code. E0006 is what RFC 0014 rule 8 gives and what RFC 0050 uses.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text` on canonical-layout programs, for this revision:

| Program | Tokens |
| --- | --- |
| `fib(n Int)Int fail{if n<2{return n}return fib(n-1)+fib(n-2)}main io fail{print fib(10)}` (RFC 0105 form, with two `fail` marks) | 34 |
| `fib(n Int)Int{if n<2{return n}return fib(n-1)+fib(n-2)}main io{print fib(10)}` (this RFC) | 32 |
| `sq(n Int)Int{return n*n}example sq(3)==9 main io{var i=1 while i<=3{print sq(i)i=i+1}}` (this RFC) | 35 |

The third row matches RFC 0113's measured count for the same program. The two `fail` marks cost 2 tokens. The counter ignores whitespace, so layout does not change the counted cost.

Removed relative to RFC 0048: the `;` token, the `fn` keyword, the `:` token, the `//` comments, the `\n` escape, the `()` of zero-parameter declarations, the annotation syntax on `let` and `var`, and the `fail` mark. Added: rules 4, 13 and 14, the codes E0002 and E0003, and rules G2 to G13.

Card. The kernel card lines are changed by RFC 0113 (W4) and RFC 0109. This RFC adds no card line. The core spec and card totals are checked by the merge bot and were not measured here.

## Test plan

Conformance tests are `.test` files in `conformance/lex/`, one per row. Each `meta` block states `id: lex/<name>`, `rfc: 0104`, and `kind`. Run and compile-error rows are checked by `tools/check/conformance.py`:

- `run`: `expect-stdout` is the program's output with its final LF left out (the runner removes one trailing LF). `expect-exit` is 0.
- `compile-error`: `expect-errors` holds one JSON object per error, with `code` and `span` (`{"start","end"}`, end exclusive). Add `fix` only where the row names one. No other keys are given.
- A source byte that cannot be typed (LF, CR, BOM) is written with `source-escapes: hex` in `meta`, as `\x0A`, `\x0D` or `\xEF\xBB\xBF`.

Byte offsets count from the first byte of the program. Every program is in canonical layout except where the row is about layout.

Run tests:

| Test | Program | Output | Covers |
| --- | --- | --- | --- |
| `v6-min` | `main io{}` | none | declaration with no parentheses, empty block |
| `v6-print` | `main io{print 1 print 2}` | `1`, `2` | `print`, `INT`, statements with no separator |
| `v6-ret-last` | `f(n Int)Int{return n+1}main io{print f(1)}` | `2` | parameter, result type, `return expr` |
| `v6-ret-bare` | `g(n Int)io{if n==0{return}print n}main io{g(0)g(1)}` | `1` | bare `return`, `if` without `else`, call statement |
| `v6-if-else` | `main io{if false{print 1}else{print 2}}` | `2` | `else` |
| `v6-while` | `main io{var i=0 while i<2{i=i+1}print i}` | `2` | `var`, `while`, assignment |
| `v6-params` | `two(a Int,b Int)io{print a print b}main io{two(1,2)}` | `1`, `2` | two parameters, call with arguments |
| `v6-result-example` | `h Int{return 1}example h()==1 main io{print h()}` | `1` | result type, no parentheses, `example`, call primary |
| `v6-unary` | `main io{print-((4))}` | `-4` | unary `-`, nested parentheses |
| `v6-logic` | `main io{if not false and true or false{print 1}}` | `1` | `not`, `and`, `or`, `true`, `false` |
| `v6-cmp-all` | `main io{if 1<=1 and 2>=2 and 1!=2 and 1==1 and 2>1 and 1<2{print 1}}` | `1` | all six `cmp_op` |
| `v6-text` | `main io{print"x"}` | `x` | `TEXT` as the argument of `print` |
| `v6-text-lf` | `main io{print"a\x0Ab"}`, `source-escapes: hex` | `a`, `b` on two lines | raw LF is content (rule 9) |
| `v6-text-escape` | `main io{print"a\"b\\c"}` | `a"b\c` | `\"` and `\\` escapes |

Compile-error tests (one record each; `fix` only where stated):

| Test | Program | Record at | Code |
| --- | --- | --- | --- |
| `v6-err-cr` | `main io{`, CR, `print 1}` (hex) | bytes 8 to 9 (the CR) | E0001 |
| `v6-err-semi` | `main io{print 1;print 2}` | bytes 15 to 16 (the `;`) | E0001 |
| `v6-err-colon` | `main io{let a:Int=1}` | bytes 13 to 14 (the `:`) | E0001 |
| `v6-err-comment` | `main io{print 1//2}` | bytes 16 to 17 (the second `/`) | E0100 |
| `v6-fmt-two-spaces` | `main io{print  1}` | bytes 13 to 15, fix replacement ` ` | E0002 |
| `v6-fmt-missing-space` | `main io{print 1print 2}` | bytes 15 to 15, fix replacement ` ` | E0002 |
| `v6-fmt-space-punct` | `main io{print (1)}` | bytes 13 to 14, fix replacement empty | E0002 |
| `v6-fmt-newline` | `main io{`, LF, `print 1}` (hex) | bytes 8 to 9, fix replacement empty | E0002 |
| `v6-fmt-trailing-lf` | `main io{}` then LF (hex) | bytes 9 to 10, fix replacement empty | E0002 |
| `v6-fmt-leading-space` | ` main io{}` | bytes 0 to 1, fix replacement empty | E0002 |
| `v6-err-zero-fix` | `main io{print 007}` | bytes 14 to 17, fix replacement `7` | E0006 |
| `v6-err-zero-00` | `main io{print 00}` | bytes 14 to 16, fix replacement `0` | E0006 |
| `v6-err-int-big` | `main io{print 9223372036854775808}` | bytes 14 to 33 | E0500 |
| `v6-err-escape` | `main io{print"\n"}` | bytes 14 to 16 | E0005 |
| `v6-err-unterminated` | `main io{print"ab` (file ends) | bytes 13 to 16 | E0005 |
| `v6-err-keyword-let` | `let let=1` | bytes 0 to 3 (first `let`) | E0003 |
| `v6-err-keyword-let-block` | `main io{let let=1}` | bytes 12 to 15 (second `let`) | E0003 |
| `v6-err-keyword-io-name` | `io io{}` | bytes 0 to 2 | E0003 |
| `v6-err-keyword-fail-name` | `fail io{}` | bytes 0 to 4 | E0003 |
| `v6-err-keyword-param` | `f(return Int)io{}` | bytes 2 to 8 | E0003 |
| `v6-err-ptype` | `f(t Text)io{}` | bytes 4 to 8 | E0100 |
| `v6-err-empty-params` | `f()Int{}` | bytes 2 to 3 | E0100 |
| `v6-err-result-order` | `f io Int{}` | bytes 5 to 8 | E0100 |
| `v6-err-fail-mark` | `main io fail{print 1+1}` | bytes 8 to 12 | E0100 |
| `v6-err-fail-order` | `f fail io{}` | bytes 2 to 6 | E0100 |
| `v6-err-let-type` | `main io{let a Int=1}` | bytes 14 to 17 | E0100 |
| `v6-err-fn-old` | `fn main io{}` | bytes 3 to 7 | E0100 |
| `v6-err-return-mid` | `main io{return print 1}` | bytes 15 to 20 | E0100 |
| `v6-err-expr-stmt` | `main io{1+2}` | bytes 8 to 9 | E0100 |
| `v6-err-example-block` | `main io{example 1}` | bytes 8 to 15 | E0100 |
| `v6-err-cmp-chain` | `main io{print 1<2<3}` | bytes 17 to 18 | E0100 |
| `v6-err-else-if` | `main io{if true{}else if true{}}` | bytes 22 to 24 | E0100 |
| `v6-err-if-expr` | `main io{let x=if true{}}` | bytes 14 to 16 | E0100 |
| `v6-err-eof` | `main io{print 1` (file ends) | bytes 15 to 15 (EOF) | E0100 |

Format row: `lex/v6-fmt-canon`, kind `fmt`, source `fib(n Int)Int{if n<2{return n}return fib(n-1)+fib(n-2)}main io{print fib(10)}`. The formatter prints it unchanged.

Keyword-kind tests (`lex/kw-<word>` for each of the fifteen keywords, `lex/kw-fail` included) state a token kind, which no conformance kind expresses. They are node tests in the lexer's test file, with the id in the test title.

Retained RFC 0014 tests keep their names and results, since their rules are unchanged: `lex/ident-run`, `lex/int-run`, `lex/ident-keyword`, `lex/ident-ascii`, `lex/ident-io`, `lex/bad-utf8`, `lex/bom`, `lex/cr-alone`, `lex/tab`, `lex/punct-bracket`, `lex/bang-alone`, `lex/int-too-big`.

Every grammar production is reached by a `v6-` run test or compile-error test, except `ptype` and `rtype`, which are reached by `v6-err-ptype` and `v6-params`.

Retirement. Agents may not edit or delete an existing conformance test. The tests below fail under this RFC. The owner removes each file, or lists it as retired, in a `rules_changed` commit. In this checkout only `lex/v4-lf-only` and `kernel/print-one` exist.

- `lex/v4-lf-only` (present): its program is `fn main() io {`, a line feed, and `}`. A line feed is E0002 (rule 4). Replaced by `v6-fmt-newline`.
- `lex/punct-semicolon`: `;` is E0001 now.
- `lex/comment-line`: comments are removed.
- `lex/kw-fn`: `fn` is an identifier. `lex/kw-while`, `lex/kw-return`, `lex/kw-example` and `lex/kw-print` are replaced by the keyword-kind node tests.
- `lex/text-escape`: if it tests the `\n` escape, that escape is removed. Replaced by `v6-text-escape`.
- `lex/text-unterminated`: the span now runs to the end of the file, since a line feed inside text is content.
- `lex/int-leading-zero`: rule 8 adds a fix. If its expected record has no fix, it fails and is replaced by `v6-err-zero-fix`.
- `lex/newline-in-group`, `lex/newline-blank`: line feeds outside text are E0002 (rule 4), not whitespace.
- `lex/ws-crlf`: CR is E0001 (rule 2).

`kernel/print-one` uses `fn` and `()`. This RFC does not change it. Its retirement is gated by RFC 0109.

## Open questions

1. **`false` is two tokens.** Under the counter `false` costs 2 and `true` costs 1. Principle 8 needs a measurement before a longer form is kept. The owner should decide whether to measure it or accept the cost.
2. **`print(e)` still parses.** It reads as `print` followed by the grouped expression `(e)`, so `print(e)` and `print e` are two spellings of one statement. Options: (a) accept the grouping (this draft); (b) reject a `print` argument that is one parenthesised group, with a new code; (c) leave it to the formatter, which then prints `print e` but gives no compile error. The owner should choose. Nothing else depends on the choice.
3. **Retirement of the tests listed above.** The owner decides the mechanism. This RFC does not edit or delete them.
4. **E0003 block.** E0003 is in the lexical range (E0001 to E0099) but the parser reports it. Moving it to a syntax code would need a new code, chosen before any PR emits it.

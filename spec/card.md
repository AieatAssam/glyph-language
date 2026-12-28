# Glyph

Source: *.gl, compiler glyphc

# Card: kernel

Types: Int, Bool, [Int], Text, declared. Text: immutable bytes, literal "...", == and != compare bytes, len(t) and at(t,i) (Int, traps index), line() reads one line of input.
Type decl: type N{A(T,...)|B} (fields Int or Bool; a bare tag has none).
Value: A(e,...) or B. Stmt: match e{A(x,...)block B block}, one arm per tag, fields read there only.
Stmts, no separator: let x=e | var x=e | x=e (var only) | a[i]=x | f(a) | print e,... | if e{}[else{}] | while e{} | return [e] (last in a block).
Call f() or f(a,...), as a statement or inside an expression: print sq(7), let r=fib(10).
Decl: name [(p T,...)] [R] [io] {block} [example e]. Params: name T. No parameters: no parentheses. Example: sq(x Int)Int{return x*x}. Declarations have no separator.
Result R: a body that can end without return is E0201.
print e, and a call to an io function, need io in the caller: E0400.
Ops low to high: or; and; == != < <= > >= (no chain); + -; * / %; unary - not.
Array [Int]: arr() new; len(a); push(a,x) is a statement; a[i] reads Int. Arrays are handles, never copied. No == or print of arrays.
Int: 64-bit. + - * unary - trap overflow; / % trap divide-by-zero; MIN/-1 traps overflow; MIN%-1 is 0.
Any function may trap, and input() and line() may trap input. No mark says so.
getc(): Int io. Next byte of standard input, 0 to 255; -1 at end. Skips nothing; never traps.
more(): io Bool, true until input ends: skips spaces, tabs, CR and LF, reads nothing else; false at end.
print e,...: Int in decimal or Text bytes, in order with no gap; then LF. Bool: E0200.
Entry: main [io]. No parameters, no result; it may carry example.
Ex: example e after a decl; e is Bool; calls no io function or input.
A false or trapping example: E0202.
fail: a keyword with no form. Any use is E0100.
Trap: stderr "trap: K" and LF, exit 1. K: overflow, divide-by-zero, stack-exhausted, step-exhausted, input, index, memory.

# Card: diagnostics

Diagnostic: one line on stderr, compact JSON: `{"code":"E0006","span":{"start":12,"end":15}}`. `code` is `E` + 4 digits. `span` is byte offsets into the file named on the command line, end exclusive. Optional `"fix":{"span":{"start":N,"end":N},"replacement":S}` when one edit repairs the code. No other key.

Meaning of a code: `glyphc explain E0006` prints its catalogue entry. Nothing else on stderr says what a code means.

No errors: no diagnostic lines, exit 0. Trap: exit 1 and `trap: <kind>` on stderr, no code.

Codes: E0001-E0099 lexical, E0100-E0199 syntax, E0200-E0299 types, E0300-E0399 names, E0400-E0499 effects, E0500-E0599 limits. Codes live in spec/errors.json and are never reused.

# Card: lexical

Source: UTF-8, no BOM. TAB, CR and other control characters: E0001.

Word: ASCII letter or `_`, then letters, digits, `_`. Case-sensitive. Keywords (17): let var if else while return true false and or not example io print fail type match. Other words are identifiers: fn Byte byte int Int Bool. Binding Int, Bool, Byte, byte, int, input, arr, len or push, or a function name: E0300.

Tokens: `( ) [ ] { } , = == != < <= > >= + - * / % |`, INT, TEXT, IDENT, EOF.

INT: `0`, or 1-9 then digits. Max 9223372036854775807 (checker: E0500). Leading zero: E0006, fix drops zeros.

TEXT: `"..."`. Raw LF allowed. Escapes `\"` and `\\` only; other `\`: E0005. Unclosed at end of file: E0005.

No comments: `//` is two `/`. Other printable ASCII (`: ; . # ' ? @ $ ^ & ~`, backquote, backslash outside text, and `!` not before `=`): E0001.

Layout: spaces and LF are free between tokens, except `1put` (no gap between two word characters): E0002, fix one space. Lexer stops at the first lexical error.

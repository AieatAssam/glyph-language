---
status: accepted
votes:
  designer-min: approve
  designer-prag: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: modules
Amends: RFC 0104 (lexical-syntax-v6): rule 7 (keywords, seventeen to eighteen) and the `program` production. RFC 0116 made the keyword list seventeen. Every other rule of RFC 0104 and RFC 0109 stands.

## Summary

A program may be split across files. `use NAME` at top level imports every top-level function of `NAME.gl`, in the same directory, into the file that holds the `use`. A module is one file. Its own imports are not visible to its users, and a module is never the entry of a program. One word, `use`, becomes a keyword.

## Motivation

The readiness checklist (spec section 9) lists `modules` as open; no finding or user issue names it. RFC 0109 makes one file the whole program (M1, F6), so every program must fit one file and every model reads all of it. RFC 0109 already addresses declarations as `<file>::<name>` (A1), so the file is the unit of address. This RFC makes it a unit of meaning too.

## Design

Normative. Each rule binds implementers. Examples use the spellings of RFC 0116: `print`, `return`, `example`.

Grammar. The `program` production of RFC 0104 reads:

    program = { use | decl } EOF
    use     = "use" IDENT

`decl` is unchanged. `use` is valid only at top level.

MD1. `use` is a keyword. Where the grammar requires an `IDENT` (a declaration name, a parameter name, or the name after `let` or `var`) it is E0003 at the keyword. Where the grammar accepts no keyword at a position (a statement start, an expression) it is E0100 at the keyword. This is RFC 0104 G3.

MD2. `use NAME` names the module file `NAME.gl` in the directory of the file that holds the `use`. The module's name is its file name without `.gl`. If `NAME` is `Int`, `Bool`, `Byte`, `byte`, `int` or `input`, it is E0300 at `NAME` and no file is read. Otherwise a missing file, or a file whose name is not a word, is E0305 at `NAME` (MD6). A module name is not a value and binds nothing.

MD3. Imports are not transitive. A file sees its own top-level functions and the top-level functions of each module its own `use` lines name. It does not see what those modules use.

MD4. Within one file, its top-level functions and the names imported by its `use` lines form one scope. A name bound twice is E0300. If an import clashes with a declaration in the file, the error is at the declaration's name. If two imports clash, the error is at the `NAME` of the later `use` in source order. Using the same module twice is such a clash. Declaration order does not matter (F6).

MD5. A module has no `main`. `glyphc check --module FILE` checks a module with the checks of RFC 0109 except M1: it does not require `main`. A `main` declared in a module is E0300 at its name. Without `--module`, `check` treats its file as an entry and applies RFC 0109 M1.

MD6. The gate. After a file parses and MD2's name checks pass, its other checks do not start until each module it uses directly has passed `check --module`, including that module's own gate. A module fails if it is missing, if it fails MD5 or its own gate, or if it is still in progress when a `use` reaches it (a cycle). The `use` that reaches a file in progress is the failing use, and the file holding it reports E0305 at that `use`'s `NAME`. Any other file with a failing module reports E0305 at the `NAME` of its first failing `use` in source order, and nothing else. A module's own errors are reported only by `check --module` on that module, so every span lies in the file named on the command line.

MD7. Examples. Each file's examples run in the check of that file, as RFC 0109 EX3 states. Because of MD6, a module's failing example is reported as E0305 in each file that uses it.

MD8. Build and run. `build FILE` and `run FILE` compile the entry FILE with every module reached from it by `use` lines, as one program. The compiler emits the entry's functions in source order, then each module's functions in the order a depth-first walk of `use` lines first reaches them, each module once. This order has no meaning; it keeps output byte-identical (RFC 0020). M1 applies to the entry only.

MD9. A declaration's address is unchanged: `<file>::<name>`, with `<file>` the repo-relative path of the declaring file (RFC 0109 A1).

## Alternatives

- **Qualified names, `util.f`.** Rejected. It needs a `.` token, which RFC 0104 rule 2 forbids.
- **One command-line list of files.** Rejected. Spans would need a file key, and RFC 0004 allows no other key in a diagnostic record.
- **`use` as a bare identifier.** Rejected. A `use` line would need lookahead to tell it from a declaration. A keyword costs one token.
- **Transitive imports.** Rejected. More names to track, no fewer tokens.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text` on scratch text, not repo files.

- `use` alone: 1 token. `use util`: 2 tokens.
- One file, `f(a Int)Int{return a+1}main io{print f(1)}`: 18 tokens.
- Two files, `use util main io{print f(1)}` (10 tokens) and `f(a Int)Int{return a+1}` (10 tokens): 20 tokens in total. The split costs the 2 tokens of `use util`.
- Card: the keyword line, 17 words at 22 tokens, becomes `Keywords (18): let var if else while return true false and or not example io print fail type match use.` at 23 tokens. One line is added after the `Decl:` line: `Modules: top-level "use NAME" imports every top-level name of NAME.gl in the same directory, not transitively. Module file: glyphc check --module F, no main. Missing, main, cyclic or failing module: E0305 at NAME.` at 53 tokens. The card is 912 tokens now; about 966 with both. Cap 2,000.
- Core spec: the six files now total 6,343 tokens (measured), cap 12,000. The change is one word in `lexical.md` rule 7, one in `records.md` L1, and the `program` production in `grammar.md`.

## Test plan

Multi-file tests name each file and its text; `main.gl` is the entry. Ids are `mod/<name>`.

Run tests (stdout and exit status):
- `mod/use-one`: `main.gl` is `use util main io{print f(1)}`; `util.gl` is `f(a Int)Int{return a+1}`. Stdout `2`, exit 0.
- `mod/use-chain`: `main.gl` is `use a main io{print f(1)}`; `a.gl` is `use b f(a Int)Int{return g(a)}`; `b.gl` is `g(a Int)Int{return a*2}`. Stdout `2`, exit 0.
- `mod/check-module`: `check --module util.gl` on `f(a Int)Int{return a+1}`. Exit 0, no output.

Compile-error tests (expected diagnostic record):
- `mod/err-not-transitive`: `main.gl` is `use a main io{print g(1)}`; `a.gl` and `b.gl` are as in `mod/use-chain`. E0301 at bytes 20 to 21 (`g`).
- `mod/err-missing`: `main.gl` is `use zz main io{}`. E0305 at bytes 4 to 6.
- `mod/err-main-in-module`: `main.gl` is `use a main io{}`; `a.gl` is `main io{}`. E0305 at bytes 4 to 5 in `main.gl`.
- `mod/err-cycle`: `main.gl` is `use a main io{}`; `a.gl` is `use main f{}`. E0305 at bytes 4 to 8 (`main`) in `a.gl`, the closing use. E0305 at bytes 4 to 5 (`a`) in `main.gl`.
- `mod/err-dup-decl`: `main.gl` is `use a f(x Int)Int{return x}main io{print f(1)}`; `a.gl` is `f(a Int)Int{return a}`. E0300 at bytes 6 to 7 (the declaration `f`).
- `mod/err-dup-import`: `main.gl` is `use a use b main io{}`; `a.gl` and `b.gl` each are `f{}`. E0300 at bytes 10 to 11 (the second `b`).
- `mod/kw-use-name`: `use use main io{}`, one file. E0003 at bytes 4 to 7.
- `mod/use-in-block`: `main io{use a}`, one file. E0100 at bytes 8 to 11.
- `mod/use-reserved`: `use Int main io{}`, one file. E0300 at bytes 4 to 7; no file is read.

E0003, E0100, E0300 and E0301 are in `spec/errors.json`. This RFC adds one entry, E0305: "a `use` names a module that is missing, fails its checks, has `main`, or is in a cycle", at the `NAME` of the `use` (MD2, MD6). Its code is new: no catalogue entry or in-force RFC uses it.

## Open questions

- Whether a module may live in a subdirectory. A path needs a `/` token that RFC 0104 does not have. This RFC does not add one.

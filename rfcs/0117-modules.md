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
Amends: RFC 0104 (lexical-syntax-v6): rule 7 (the keyword list gains `use`) and the `program` production. Every other rule of RFC 0104 and RFC 0109 stands.

## Summary

A program may be split across files. `use NAME` at top level imports every top-level function of `NAME.gl`, in the same directory, into the file that holds the `use`. A module is one file. Its own imports are not visible to its users, and a module is never the entry of a program. One word, `use`, becomes a keyword.

## Motivation

The readiness checklist (spec section 9) lists `modules` as open. No finding or open user issue names it; the checklist item is the ground. RFC 0109 makes one file the whole program (M1, F6), so every program must fit one file and every model read pays for all of it. RFC 0109 already addresses declarations as `<file>::<name>` (A1); this RFC makes the file a unit of meaning too.

## Design

Normative. Each rule binds implementers.

Grammar. The `program` production of RFC 0104 reads:

    program = { use | decl } EOF
    use     = "use" IDENT

`decl` is unchanged. `use` is valid only at top level.

MD1. `use` is a keyword. Where a name is required it is E0003 at the keyword (RFC 0104 G3). In a block, or as a parameter, it is E0100 at the keyword.

MD2. `use NAME` names the module file `NAME.gl` in the directory of the file that holds the `use`. The module's name is its file name without `.gl`. If `NAME` is `Int`, `Bool`, `Byte`, `byte`, `int` or `input`, it is E0300 at `NAME` and no file is read. Otherwise a missing file, or a file whose name is not a word, is E0305 at `NAME` (MD6). A module name is not a value and binds nothing.

MD3. A module's imports are not transitive. A file sees its own top-level functions and the top-level functions of each module its own `use` lines name. It does not see what those modules use.

MD4. Within one file, its top-level functions and the names imported by its `use` lines form one scope. A name bound twice is E0300. If an import clashes with a declaration in the file, the error is at the declaration's name. If two imports clash, the error is at the `NAME` of the later `use` in source order. Using the same module twice is such a clash. Declaration order does not matter (F6).

MD5. A module has no `main`. A module is checked by `glyphc check --module FILE`, which runs the checks of RFC 0109 except M1: it does not require `main`. A `main` declared in a module is E0300 at its name. Without it, `check` applies M1 as RFC 0109 states.

MD6. The gate. After a file parses, and after MD2's reserved-name check, the file's other checks do not start until each module it uses, directly or through other modules, passes `check --module`. A module fails if it is missing, if it fails any check under MD5, or if it is reached again from itself through `use` lines (a cycle). A cycle is a failure of the module whose `use` closes it: that module's own check reports E0305 at the `NAME` of that `use`. If any module of a file fails, the file reports E0305 at the `NAME` of its first failing `use` in source order and nothing else. So every diagnostic's span lies in the file named on the command line.

MD7. Examples. Each file's examples run in the check of that file, as RFC 0109 EX3 states. Because of MD6, a module's failing example is reported as E0305 in each file that uses it.

MD8. Build and run. `build FILE` and `run FILE` compile the entry FILE together with every module reached from it by `use` lines, as one program. The compiler emits the entry's functions in source order, then each module's functions in the order a depth-first walk of `use` lines first reaches them. M1 applies to the entry: exactly one `main` in the entry file.

MD9. A declaration's address is unchanged: `<file>::<name>`, where `<file>` is the repo-relative path of the file that declares it (RFC 0109 A1).

## Alternatives

- **Qualified names, `util.f`.** Rejected. It needs a `.` token, which RFC 0104 rule 2 forbids. Unqualified import needs neither.
- **One command-line list of files.** Rejected. Spans would need a file key, and RFC 0004 allows no other key in a diagnostic record.
- **`use` as a bare identifier.** Rejected. A declaration `util Int{...}` and an import `util main io{...}` would need lookahead to tell apart. A keyword costs one token.
- **Transitive imports.** Rejected. Each file would see names it does not name.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. Programs use the tree's spellings (`print`, `return`).

- `use` alone: 1 token. `use util`: 2 tokens.
- `use util main io{print f(1)}`: 10 tokens. `f(a Int)Int{return a+1}`: 10 tokens.
- One file, `f(a Int)Int{return a+1}main io{print f(1)}`: 18 tokens. The two-file split is 10 + 10 = 20 tokens: the split costs the 2 tokens of the `use util` line.
- Card: the keyword line changes from 17 words to 18, `use` appended; the 18-word line measures 23 tokens. One line is added after the `Decl:` line: `Modules: top-level "use NAME" imports every top-level name of NAME.gl in the same directory, not transitively. Module file: glyphc check --module F, no main. Missing, main, cyclic or failing module: E0305 at NAME.` It measures 53 tokens. The card measures 912 tokens now; with both changes it is about 966. The cap is 2,000.
- Core spec: six files measure 6,343 tokens now (`lexical.md` 1,256; `grammar.md` 1,377; `records.md` 1,092; `kernel.md` 1,579; `name.md` 177; `diagnostic.md` 862). The edits are one word in rule 7 and the `program` production. The cap is 12,000.

## Test plan

Single-file rows are `.test` files under `conformance/mod/`, with `id: mod/<name>` and `kind: compile-error`:
- `mod/kw-use-name`: `use use main io{}`. E0003 at bytes 4 to 7.
- `mod/use-in-block`: `main io{use a}`. E0100 at bytes 8 to 11.
- `mod/use-reserved`: `use Int main io{}`. E0300 at bytes 4 to 7; no file is read.
- `mod/err-missing`: `use zz main io{}`, one file. E0305 at bytes 4 to 6.

Multi-file cases are node tests in `compiler/stage0/src/modules/modules.test.ts`. Each test writes its files to a temporary directory; `main.gl` is the entry. The conformance runner reads one source per test, so these cases cannot be `.test` files.

Run tests (stdout and exit status):
- `mod/use-one`: `main.gl` is `use util main io{print f(1)}`; `util.gl` is `f(a Int)Int{return a+1}`. Stdout `2`, exit 0.
- `mod/use-chain`: `main.gl` is `use a main io{print f(1)}`; `a.gl` is `use b f(a Int)Int{return g(a)}`; `b.gl` is `g(a Int)Int{return a*2}`. Stdout `2`, exit 0.
- `mod/check-module`: `check --module util.gl` on `util.gl` as `f(a Int)Int{return a+1}`. Exit 0, no output.

Compile-error cases (record, file and span):
- `mod/err-not-transitive`: `main.gl` is `use a main io{print g(1)}`; `a.gl` and `b.gl` as in `mod/use-chain`. E0301 in `main.gl` at bytes 20 to 21 (`g`).
- `mod/err-main-in-module`: `main.gl` is `use a main io{}`; `a.gl` is `main io{}`. E0305 in `main.gl` at bytes 4 to 5.
- `mod/err-cycle`: `main.gl` is `use a main io{}`; `a.gl` is `use main f{}`. E0305 in `a.gl` at bytes 4 to 7 (`main`, MD6). E0305 in `main.gl` at bytes 4 to 5 (`a`).
- `mod/err-dup-decl`: `main.gl` is `use a f(x Int)Int{return x}main io{print f(1)}`; `a.gl` is `f(a Int)Int{return a}`. E0300 in `main.gl` at bytes 6 to 7 (the declaration `f`).
- `mod/err-dup-import`: `main.gl` is `use a use b main io{}`; `a.gl` and `b.gl` each declare `f{}`. E0300 in `main.gl` at bytes 10 to 11 (the second `b`).

E0003, E0100, E0300 and E0301 are in `spec/errors.json`. This RFC adds one entry, E0305: "a `use` names a module that is missing, fails its checks, has `main`, or is in a cycle" (MD2, MD6), at the `NAME` of the `use`. Its code is new.

## Open questions

- Whether a module may live in a subdirectory. A path needs a `/` token that RFC 0104 does not have. This RFC does not add one.

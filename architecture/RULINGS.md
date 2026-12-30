# Architect rulings

Binding on designers and implementers. A ruling picks which accepted text holds; it adds no language design.
Entry format: heading with date and issues, the question, `governs: RFC <n>`, one `retire: <id>` line per
conformance test retired or to be rewritten, and what implementers must do.

## Pending

- None.

## Rulings

## 2026-12-04, issues #1021 and #1036

Question: which RFC governs the `fail` declaration mark? RFC 0104 puts `"fail"` after `io` in the `decl` production and in rule G10. RFC 0109 removes it.

governs: RFC 0109

retire: parse/v6-fail-mark-run

Ruling: RFC 0109 governs. It was accepted later, and it names RFC 0104 as the text it amends (its `decl` production and rule G10). `fail` is not a declaration mark. `fail` stays a keyword (RFC 0104 rule 7). A `fail` where a mark or a block is expected is E0100 at that keyword.

Implementers must:

- Remove `[ "fail" ]` from `decl` in `spec/core/grammar.md`. Rule G10 reads: the marks come in this order: result type, then `io`. Remove `fail` from the lists in G9 and G12 of that file.
- Keep `fail` in the keyword list.
- Keep `parse/v6-gram-fail-order`, `parse/v6-err-fail-order` and `parse/v6-fail-mark` as they are. On main their expectations are E0100 at `fail` (bytes 2 to 6, and 8 to 12), which matches this ruling. The Pending item described them as expecting `fail` to be accepted; the files on main do not say that.
- Keep `kernel/kc-fail-after-io` and `kernel/kc-fail-after-name`.
- `parse/v6-fail-mark-run` is on PR 1073 and not on main. It expects `fail` to be accepted after `io`, which this ruling rejects. Delete it, or rewrite its expectation to E0100 at `fail`.

## 2026-12-05, issue #1061

Question: what span does E0001 take for invalid UTF-8? Lexical rule 1 (RFC 0104) says "E0001 at the first invalid byte". The span table row for E0001 in `spec/core/diagnostic.md` (also RFC 0104) says "The character". Invalid UTF-8 has no character, so the two disagree for that case.

governs: RFC 0104

retire: none

Ruling: For invalid UTF-8 the span is the first invalid byte, as lexical rule 1 says. The table's "The character" covers every other E0001 case. The in-force test `lex/v6-src-bad-utf8-first` already expects this span (bytes 12 to 13), so no test changes.

Implementers must:

- Keep `lex/v6-src-bad-utf8-first` and `lex/v6-src-bad-utf8-text` as they are.
- Make the compiler's E0001 span for invalid UTF-8 the first invalid byte.

## 2026-12-05, issue #1064

Question: `spec/core/name.md` says the subcommands of `glyphc` "are `check`, `run` and `build`". RFC 0112 (accepted) adds `glyphc explain CODE`.

governs: RFC 0112

retire: none (no conformance test names the subcommand list or `explain` in its source)

Ruling: RFC 0112 governs. It was accepted later and is the only accepted text that decides `explain`. `glyphc explain` is a subcommand. The list in `name.md` is stale. This ruling does not decide `fmt`, which is also missing from that list; see issue #1067.

Implementers must:

- Add `explain` to the subcommand list in `spec/core/name.md`, so it reads `check`, `run`, `build` and `explain`.
- Keep `explain` as RFC 0112 defines it (its decision D7).

## 2026-12-05, issue #1101

Question: may a binding or parameter take the name `Int`, `Bool`, `Byte`, `byte` or `int`, or a function name? RFC 0104 rule 6 says `Int`, `Bool` and `fn` are identifiers, and rule 7 says "No other word is reserved". RFC 0109 rule B5 makes binding one of `Int`, `Bool`, `Byte`, `byte`, `int` or a function name E0300 at the new name. `spec/card.md` lists `fn while return example print Int Bool` as identifiers.

governs: RFC 0109

retire: none (the six in-force tests `kernel/kc-reserved-int`, `kernel/kc-reserved-int-lower`, `kernel/kc-reserved-bool`, `kernel/kc-reserved-byte`, `kernel/kc-reserved-byte-cap` and `kernel/kc-reserved-fn` already expect E0300 at the new name, as B5 and F6 say)

Ruling: RFC 0109 governs. It was accepted later, and B5 and F6 address this exact point. RFC 0104 rules 6 and 7 are lexical: they say which words lex as keywords, and that every other word lexes as an `IDENT`. Rule 7's "reserved" means a keyword, the token kind. It does not say that any identifier may be bound. So each of these words is an `IDENT` token and is still E0300 when bound. This ruling does not add or remove a name from B5.

Implementers must:

- Lex `Int`, `Bool`, `Byte`, `byte`, `int` and function names as `IDENT`, as RFC 0104 rule 6 says. Do not make them keywords.
- Report E0300 at the new name when a binding or parameter takes one of these names (RFC 0109 B5).
- Keep the six `kernel/kc-reserved-*` tests named above as they are.
- Designers: `spec/card.md` lists `Int Bool` among the identifiers without saying they may not be bound. That card line is stale against B5. Rewording it is a spec edit and is not made by this ruling.

## 2026-12-06, issues #1126 and #1135

Question: may RFC 0109 subtask 22 retire `conformance/kernel/print-one.test` and delete the old-path branch that keeps `print(1)` green? RFC 0109's Test plan says the implementing PR retires `print-one`. The test's `rfc:` line names RFC 0020, which is `status: accepted` in its front matter. No accepted text on main names RFC 0020 as superseded. RFC 0048 says it is superseded, but the owner superseded RFC 0048 on 2026-11-27 (`governance/reviews/2026-11-26-alignment.md`, update note). RFC 0105 does not name RFC 0020. `governance/premise/0105.md` says `print-one.test` belongs to a superseded RFC; that is not what RFC 0020's status says.

governs: RFC 0109

retire: none. `conformance/kernel/print-one.test` is not in the tree. This ruling neither retires nor restores it.

Ruling: `print-one` is not retired by this ruling. RULES rule 8 retires a test only when its `rfc:` line names a superseded RFC, and RFC 0020 is not superseded by any text in force. RFC 0109 governs what `print` means: it is not a builtin under RFC 0109, and RFC 0109 says `print-one` uses forms the language removes. So no compiler path may give `print(1)` its RFC 0020 meaning. The owner should confirm how the test file came to be absent from the tree, since the constitution forbids deleting a test of an in-force RFC.

Implementers must:

- Do not delete any conformance test for this. None exists in the tree.
- Remove the old-path branch added in subtask 20 (the exact-text `print-one` branch marked `ponytail:` in `compile.ts`, `lexer/index.ts`, `parser/parse.ts` and `codegen.ts`) and any node test that exists only for it. Read each file before deleting from it.
- Do not add a skip list, an exception, or any new meaning for `print`.
- Subtask 22's test retirement waits for the owner to supersede RFC 0020 under RULES rule 8. Then the implementing PR deletes the test if it is present.

## 2026-12-07, issue #1141

Question: `spec/core/diagnostic.md` on main still states the record rules of RFC 0050: a record with `severity`, `message`, `file`, `line` and `column` keys, and a "Codes" table. RFC 0112 (accepted) says in its decision D8 that this file is rewritten to D1 to D7. Which text holds for the diagnostic record?

governs: RFC 0112

retire: none. No conformance test uses a `severity`, `message`, `file`, `line` or `column` key; a search of `conformance/` finds none.

Ruling: RFC 0112 governs. It was accepted later, and D8 names this file and says what it becomes. The current file is the text D8 replaces, so it does not bind the record. D8 says the Runtime traps section is unchanged, so that section stays as it is now.

Implementers must:

- Rewrite `spec/core/diagnostic.md` to RFC 0112 D1 to D7, as D8 says. A record carries `code`, `span` and, when one edit repairs the code, `fix`, and nothing else.
- Replace the `# Card: diagnostics` section of `spec/card.md` with the text in RFC 0112's K1, as D8 says.
- Do not write `severity`, `message`, `file`, `line` or `column` in a record, and do not add them back to the spec.

## 2026-12-07, issue #1131

Question: `spec/card.md` lists `Int` and `Bool` as identifiers. RFC 0109 rule B5 makes binding `Int` or `Bool` E0300.

governs: RFC 0109

retire: none

Ruling: Same question and same answer as the 2026-12-05 ruling on issue #1101 above. RFC 0109 governs, and the card line is stale. Rewording it is a spec edit for the designers.

Implementers must:

- Follow the 2026-12-05 ruling on issue #1101.

## 2026-12-07, issues #1156, #1158 and #1160

Question: gate rule 5 on PR 1136 calls RFC 0020 superseded and says `conformance/parse/legacy-fn-print-two.test` is retired under RULES rule 8. But RFC 0020 is `status: accepted`, and the 2026-12-06 ruling (issues #1126 and #1135) says no text in force supersedes it. Which holds?

governs: RFC 0020

retire: none

Ruling: RFC 0020 governs its own test. It is accepted, and no accepted text in force supersedes it. So `parse/legacy-fn-print-two` is not retired by this ruling. The gate's label "superseded" has no accepted text behind it. Whether RFC 0020 is superseded, and by which RFC, is the owner's decision under RULES rule 8 and is left open in issue #1148.

Implementers must:

- Keep `conformance/parse/legacy-fn-print-two.test` and do not delete it or change its expectations.
- Do not treat RFC 0020 as superseded in code, gate or docs until an accepted RFC names it as superseded.
- Follow the 2026-12-06 ruling on issues #1126 and #1135 for the `print` old-path branch.

## 2026-12-08, RFC 0011 subtask 6

Question: may subtask 6 add `conformance/name/bad-extension.test` (`glyphc check prog.txt` gives `E0010`) and `conformance/name/upper-extension.test` (`glyphc check PROG.GL` gives `E0010`)? The runner writes every source to `main.gl` (`tools/check/conformance.py`), and `parse_test` requires only `id` and `kind` in `--- meta`, so a test cannot name a different input file.

governs: RFC 0011

retire: none

Ruling: Not yet. The rule itself is settled: RFC 0011 says a path is a source file only when its final component ends in `.gl`, and anything else is `E0010`. What is missing is a way for a test to name its input file. That is a runner change in `tools/`, which is outside the architect's write set and is not a language decision. The owner, or whoever holds `tools/`, must add the key. The expected record also depends on the open question about E0010's span, which the architect filed on 2026-12-08 (`spec/core/name.md` against `spec/core/diagnostic.md`).

Implementers must:

- Do not add either test while the runner writes every source to `main.gl`. The node tests from subtask 4 keep covering these cases.
- After the owner adds an input-file meta key to the runner, add both tests with that key set to `prog.txt` and `PROG.GL`, expecting `E0010`. Do not state the span until the E0010 span question is decided.
- Do not add a skip list or a special case for these two paths in the compiler.

## 2026-12-09, issue #1181

Question: `spec/grammar.peg` accepts the RFC 0020 forms `fn main() io { print(1) }` and `fn main() io {}`, and uses `" "*` spacing where lexical rule 4 allows one space or none. `spec/core/grammar.md` and RFC 0109 (F1, G12) reject `f()` and `fn` as a declaration form. Which holds?

governs: RFC 0109 (grammar and spacing); RFC 0020 only for the forms that in-force test `parse/legacy-fn-print-two` runs

retire: none

Ruling: `spec/core/grammar.md` as amended by RFC 0109 is the grammar, and lexical rule 4 is the spacing. The RFC 0020 forms in the peg file bind only as far as the in-force test `parse/legacy-fn-print-two` needs them, by the 2026-12-07 ruling. Whether RFC 0020 stays accepted-but-needed or is superseded is the owner's decision (issue #1148). This ruling gives `print` no meaning (2026-12-06 ruling). The peg header's condition "until RFC 0105 retires it" names an event that is not in force: RFC 0105 is superseded and does not name RFC 0020.

Implementers must:

- Make the peg spacing exact: each gap is none or one space exactly as lexical rule 4 gives. Remove the `" "*` looseness and its ponytail note.
- Keep the RFC 0020 forms in the peg file only for `parse/legacy-fn-print-two`. Add no other RFC 0020 form, and do not widen any form to fit a test.
- Correct the peg header so that it names the real condition: RFC 0020 is superseded by an accepted RFC that says so.
- Note for the owner, under #1148: the source of `parse/legacy-fn-print-two` (`fn main() io { print(2) }`) has gaps that lexical rule 4 makes E0002. The test is not changed by this ruling. No implementer may make the lexer accept those gaps or add an exception for the test.

## 2026-12-09, issue #1180

Question: `architecture/ROADMAP.md` (M2b) says RFC 0020 is superseded. The rulings of 2026-12-06 and 2026-12-07 say RFC 0020 is accepted and not superseded. Which holds for RFC 0020's status?

governs: RFC 0020

retire: none

Ruling: RFC 0020 is accepted. No accepted text in force supersedes it (rulings of 2026-12-06 and 2026-12-07). The roadmap sentence is a status claim that no accepted text supports. Whether RFC 0020 is superseded is the owner's decision under RULES rule 8 (issue #1148). This ruling does not edit the roadmap.

Implementers must:

- Do not treat RFC 0020 as superseded anywhere until an accepted RFC names it as superseded.
- Treat the M2b sentence "belong to superseded RFC 0020" as stale. The owner or designers correct it once issue #1148 is decided.

## 2026-12-09, issues #1179 and #1166

Question: `spec/card.md` says "Text literal only as the whole argument of put." `spec/core/grammar.md` has `primary = INT | TEXT | ...`, so the grammar accepts a text literal in any expression position. Do the card and the grammar contradict each other?

governs: RFC 0109

retire: none

Ruling: No contradiction in force. RFC 0109 T3 says a text literal is valid only as the whole argument of `put`, and anywhere else it is E0200 at the literal, with type `?`. That is a checker rule. The grammar says what parses, and RFC 0109's plan (decision 7) has the parser accept a `TEXT` token as a primary everywhere so the checker can report E0200. The card line restates T3 and is correct. Both stand as written.

Implementers must:

- Keep T3: a text literal outside the whole argument of `put` is E0200 at the literal.
- Keep `primary` accepting `TEXT` in `spec/core/grammar.md`.
- Designers may add "else E0200" to the card line for clarity. That is an optional spec edit and is not required by this ruling.

## 2026-12-09, issues #1178 and #1167

Question: `spec/core/name.md` says a path that is not a source file gets `E0010` "as the diagnostic section defines". `spec/core/diagnostic.md` has no span row for `E0010`, and `spec/errors.json` gives `E0010` a message and meaning only. Which text gives `E0010` its span?

governs: RFC 0112 (for the record form; no accepted RFC decides the E0010 span)

retire: none

Ruling: Neither accepted text decides it. RFC 0112 D3 requires every record to have a `span` as byte offsets into the file named on the command line, and it does not say which bytes a bad path points at. No accepted text gives `E0010` a span row, so the cross-reference in `name.md` points at nothing. No span is decided here. The designer of RFC 0112, the newer of the RFCs that bear on the point, revises it. The `name.md` cross-reference stays until then.

Implementers must:

- Do not state, test or implement a span for `E0010`. Do not invent one in the compiler.
- Keep the "no conformance test for the `E0010` span" position from the 2026-12-08 ruling (RFC 0011 subtask 6).
- Do not treat `name.md` as defining a span until the revision lands.

## 2026-12-10, issue #1186

Question: gate rule 5 on PR 1136 fails `conformance/parse/legacy-fn-print-two.test` and says the test is retired under RULES rule 8. The 2026-12-07 ruling (issues #1156, #1158, #1160) says RFC 0020 is not superseded and the test stays with its expectations unchanged. Which holds for this test, and what should PR 1136 do?

governs: RFC 0020

retire: none

Ruling: The 2026-12-07 ruling holds. RFC 0020 is accepted and no accepted text in force supersedes it, so the test is not retired. The gate's "retired" label has no accepted text behind it. Of the three options in the issue, (c) changes the test's status and is the owner's decision under RULES rule 8 (issue #1148). Option (a), keeping PR 1136 red until that decision, is what the rulings require now. Option (b), letting the gate treat in-force RFC 0020 tests as expected-fail, is a change to the gate in `tools/`, which is outside the architect's write set; the architect does not choose it, and the owner may. This ruling does not decide whether the gate changes.

Implementers must:

- Keep `conformance/parse/legacy-fn-print-two.test` unchanged. Do not delete it, rewrite it, or make it pass by a compiler exception or a lexer change.
- Remove gate rule 5's retirement of this test only through an owner change to `tools/` or to RFC 0020's status. Until then PR 1136 stays red on that rule, and its body should say so.
- Do not treat RFC 0020 as superseded in code, gate or docs until an accepted RFC names it as superseded.

## 2026-12-11, owner note: RFC 0020 is superseded (issue #1148, RFC 0109 subtask 22, PR 1136)

Question: is RFC 0020 (kernel-v8) in force, and is `parse/legacy-fn-print-two` retired?

governs: RFC 0109

retire: parse/legacy-fn-print-two

Owner note, not an architect ruling. The owner superseded RFC 0020 on 2026-11-23 (commit 3f1aaaec, `Owner-Supersedes-RFC: 0020`, audit event `rfc_superseded`). The file `rfcs/0020-kernel-v8.md` went on saying `status: accepted` because the tooling did not write the status back; that was a tooling fault, fixed on 2026-12-11. The same holds for RFCs 0004, 0014, 0024, 0035, 0037, 0048, 0050, 0085, 0086, 0093 and 0105: all superseded by the owner, all now marked so in their files. The gate was right to call the test retired.

Every earlier ruling above that rests on "RFC 0020 is accepted" is withdrawn on that point (the rulings of 2026-12-07 and later on `print-one`, `parse/legacy-fn-print-two` and the RFC 0020 forms in `spec/grammar.peg`). This note replaces them.

Implementers must:

- Delete `conformance/parse/legacy-fn-print-two.test` in PR 1136. Gate rule 6 allows it (RULES rule 8 and the `retire:` line above).
- Keep no RFC 0020 path: no `fn`/`print` fallback in the compiler, and no RFC 0020 forms in `spec/grammar.peg`.
- Treat RFC 0109 subtask 22 as unblocked: the retirement it waits for is confirmed.

## 2026-12-11, issue #1203

Question: `spec/grammar.peg` lines 27 to 57 use `" "*` and `" "+` for gaps. Lexical rule 4 allows exactly one space or none, so the peg accepts gaps that E0002 must reject. Lines 8 to 10 and 55 to 57 (`fn_decl`, `fn_call`, the `print` forms) are RFC 0020 forms that `spec/core/grammar.md` (RFC 0109, rules F1, G9, G12) rejects. Which holds?

governs: RFC 0109

retire: none (`parse/legacy-fn-print-two` is retired by the owner note above; this ruling does not retire it again)

Ruling: `spec/core/grammar.md` as amended by RFC 0109 is the grammar, and lexical rule 4 is the spacing. The peg must agree with both. The 2026-12-09 ruling (issue #1181) already decided the spacing: the peg's gaps are made exact. The owner note of 2026-12-11 (issue #1148) removes the basis for keeping the RFC 0020 forms in the peg, so they go too. This entry does not add or change any language form.

Implementers must:

- Make every gap in `spec/grammar.peg` none or one space, as lexical rule 4 gives. Remove each `" "*` and `" "+` looseness and the `ponytail:` note on line 20.
- Remove the RFC 0020 forms from `spec/grammar.peg`: the `fn main() io { print(1) }` example in the header, `fn_decl`, `fn_call` and the `print` forms. Keep the remaining productions matching `spec/core/grammar.md`.
- Do not add an accepting rule for any RFC 0020 form, and do not make the lexer accept a gap that E0002 rejects.
- Delete `conformance/parse/legacy-fn-print-two.test` in PR 1136 as the owner note says. Its source has gaps that E0002 rejects, so no implementer may add an exception for it.

## 2026-12-11, issue #1199

Question: `spec/card.md` line 32 lists `fn while return example print Int Bool` as identifiers. RFC 0109 rule B5 makes binding `Int`, `Bool`, `Byte`, `byte`, `int` or a function name E0300. Which holds?

governs: RFC 0109

retire: none

Ruling: Same question and same answer as the 2026-12-05 ruling on issue #1101 and the 2026-12-07 ruling on issue #1131. RFC 0109 B5 governs. RFC 0104 rule 6 lexes these words as `IDENT`, and the card line is stale about binding. This entry adds no rule.

Implementers must:

- Lex these words as `IDENT`, not as keywords. Report E0300 at the new name when one is bound (RFC 0109 B5).
- Designers: reword `spec/card.md` line 32 to say these words lex as identifiers but may not be bound (E0300). That is a spec edit and is not made by this ruling.

## 2026-12-11, plan line RFC 0104 subtask 14 (related: issue #1206, left open)

Question: subtask 14 is blocked on (a), an accepted definition of the `glyphc fmt FILE` subcommand. The runner calls it (`tools/check/conformance.py`, the `fmt` kind), but no accepted RFC defines it, and `compiler/stage0/src/cli.ts` has only `check`, `run`, `build` and `explain`. Does any accepted text let an implementer build it?

governs: RFC 0104 (subtask 14). No accepted RFC defines `glyphc fmt`.

retire: none

Ruling: No. No accepted text defines `glyphc fmt`. The `fmt` kind in the runner is tooling, not accepted text. The build spec (`docs/SPEC.md`) names `glyphc fmt <file> [--check]` in its CLI table, names a `fmt` test kind and a `fmt` pipeline stage, but does not define the output, exit status, or behaviour on a file with errors. Lexical rule 4 and the canonical form it defines say what gaps a formatted program has. They do not decide that a `fmt` subcommand exists, its output for a file, its exit status, or what it does with a file that has errors. Those are decisions about the command-line surface and the formatter's place in the toolchain (an open question in ROADMAP.md). A ruling never invents language design, so this one does not decide them. Subtask 14 stays blocked on (a), and items (b) and (c) of that plan line wait with it.

The plan line's test program also needs a correction. It uses `fail` as a declaration mark (`fib(n Int)Int fail{...}` and `main io fail{...}`). RFC 0109 removed that mark, and the 2026-12-04 ruling holds: `fail` there is E0100. Any test written from that line must drop the marks. The program is then `fib(n Int)Int{if n<2{ret n}ret fib(n-1)+fib(n-2)}main io{put fib(10)}`, and the formatter's output must equal its input.

Implementers must:

- Do not add `fmt` to `compiler/stage0/src/cli.ts`, do not write a formatter module, and do not add `conformance/lex/v6-fmt-canon.test`, until an accepted RFC defines `glyphc fmt FILE`.
- Do not add `fail` to the program of that test line. Use the form given above.
- Designers: open an RFC that defines `glyphc fmt FILE`, including its output, exit status, and behaviour on a file with errors. Alternatively, the owner may decide the runner's `fmt` kind is not part of the gate; `tools/` is outside the architect's write set, so this ruling does not choose that.

## 2026-12-12, issues #1243 and #1229

Question: how many `ex` clauses may a declaration take? `spec/card.md` (kernel card, Decl line) and RFC 0109's card line give `[ex e]`, which allows one. `spec/core/grammar.md` and `spec/core/kernel.md` give `block { "ex" expr }`, which allows zero or more.

governs: RFC 0109

retire: none

Ruling: `block { "ex" expr }` governs: zero or more `ex` clauses. RFC 0109 (accepted) gives the same `decl` production, and its rule EX1 says `ex` follows a declaration's closing `}` "or another of its examples". Its own test `kernel/example-ok` (in force) gives `double(x Int)Int{ret x*2}ex double(3)==6 ex not false` two `ex` clauses and expects output `8`. Only the card line says one. RFC 0113 (accepted, later) changes the spelling of `ex` on the card and says nothing else in the card changes; it does not decide the count, so it does not displace RFC 0109 on this point. The card line is stale.

Implementers must:

- Keep `block { "ex" expr }` in `spec/core/grammar.md` and `spec/core/kernel.md`. Accept several `ex` clauses after one declaration, as `kernel/example-ok` needs.
- Do not reject a second `ex` clause, and do not add a limit on their number.

Designers: the Decl line of `spec/card.md` should give `{ex e}` in place of `[ex e]`. RFC 0113 W4 changes the spelling of `ex` on that line to `example`; that spelling change is separate. This ruling makes no spec edit.

## 2026-12-15, issues #1270

Question: `spec/card.md` says binding `input` is E0300. RFC 0109 rule B5 lists `Int`, `Bool`, `Byte`, `byte`, `int` and function names, and does not list `input`. Two texts disagree on whether a binding named `input` is E0300.

governs: RFC 0114 (accepted, later than RFC 0109; amends RFC 0109 B5 and F6 to add `input`)

retire: none

Ruling: RFC 0114 governs. It was accepted after RFC 0109, and its rule I1 says `input` is a reserved name: a binding, parameter or declaration that takes it is E0300 at the name, and RFC 0109 B5 and F6 are amended to list it. So the card line is right, and the B5 text is stale until RFC 0114 is applied to it. This ruling adds no name. The name was reserved by RFC 0114, which is accepted; this ruling only says which accepted text holds.

Implementers must:

- Read RFC 0109 B5 as amended by RFC 0114 I1: the reserved names are `Int`, `Bool`, `Byte`, `byte`, `int`, `input`, and function names.
- Report E0300 at the new name when a binding, parameter or declaration takes `input` (RFC 0114 I1).
- Lex `input` as `IDENT`, not as a keyword (RFC 0114 I1 adds no keyword).
- Designers: the B5 text in `rfcs/0109-kernel-v47.md` is not edited by this ruling. Its amendment in RFC 0114 governs.

## 2026-12-18, issues #1315

Question: `spec/core/lexical.md` rule 7 lists `wh`, `ret`, `ex` and `put` as keywords and leaves out `while`, `return`, `example` and `print`. RFC 0113 W1 says the reverse. Which holds for these four words?

governs: RFC 0113

retire: none. The in-force conformance tests that use these words in their source already use the RFC 0113 spellings. `conformance/spell/names.test` is the only test whose source names them, and it treats them as names. Other matches are in `id:` lines, which name paths and are not source.

Ruling: RFC 0113 governs. It was accepted after RFC 0104 and RFC 0109, names both as amended, and W1 decides the keyword list directly. The keywords are the fifteen words of W1, plus `type` and `match` from RFC 0116, seventeen in all. `wh`, `ret`, `ex` and `put` are not keywords; they lex as `IDENT`. The grammar in `spec/core/grammar.md` and the kernel text already use the RFC 0113 spellings. `spec/card.md` contains none of the old words on this tree. The only other trace is the word "put" in the `E0400` message in `spec/errors.json`, which is wording and not a keyword. This ruling adds no keyword and removes none.

Implementers must:

- Lex `while`, `return`, `example` and `print` as keyword tokens. Lex `wh`, `ret`, `ex` and `put` as `IDENT` (RFC 0113 W1 and W2).
- Report E0003 at a binding, parameter or declaration that takes `while`, `return`, `example` or `print` (RFC 0113 W3).
- Keep `conformance/spell/names.test` as it is. It is in force under RFC 0113.
- Designers, optional: the `E0400` message in `spec/errors.json` says "put". A message may change wording without changing its code (`spec/core/diagnostic.md`).

## 2026-12-26, issues #1389

Question: `spec/errors.json` gives E0002 the message "non-canonical layout" and the meaning "missing space between two word tokens". RFC 0121 (accepted, later than RFC 0104) narrows E0002 and states its message as "missing space between word tokens" and its meaning as "two word tokens with no space or LF between them". Which holds?

governs: RFC 0121

retire: none. Diagnostic records carry no message or meaning text, so no test's expectation names them.

Ruling: RFC 0121 governs. It was accepted after RFC 0104, and its Diagnostics section gives the E0002 message and meaning itself, amending the E0002 row of RFC 0104's table. The `spec/errors.json` entry is the RFC 0104 wording and is stale. The code E0002, its span and its fix are unchanged. The spec core already states the narrower meaning in `spec/core/lexical.md` rule 4(b). This ruling makes no spec edit.

Implementers must:

- Emit E0002 only for the case RFC 0121 rule 4(b) gives: an empty gap between two word characters. Do not emit E0002 for any gap that rule 4(c) accepts, such as a space inside `{ }`, extra spaces, or a line end.
- Designers: set the E0002 entry in `spec/errors.json` to message "missing space between word tokens" and meaning "two word tokens with no space or LF between them", as RFC 0121 Diagnostics says.

## 2026-12-27, issues #1396

Question: RFC 0109 (accepted) and RFC 0132 (accepted, later) disagree on the span of E0200 for a call to a function with no result that is used as a value. RFC 0109 T5 says "E0200 at the call", and its in-force test `kernel/kc-void-value` (`f{}main io{let x=f()}`) expects the whole call `f()`, bytes 17 to 20. RFC 0132 rule 1 says "E0200 at the callee's `IDENT`", and its test plan expects bytes 33 to 34 for `f(1)` in `main`, which is the callee name only.

governs: RFC 0109

retire: none

Ruling: RFC 0109 T5 governs for this span: E0200 at the whole call, from the callee's first byte to the closing `)`. The default rule favours RFC 0132, since it is later and addresses the point. But RFC 0132 has no `Amends:` line and names no text it changes, and a conformance test of an in-force RFC may not be edited or deleted except by an accepted RFC that amends it with an `Amends:` line (constitution; gate rule 6). Giving RFC 0132 the callee span would leave `kernel/kc-void-value` failing with no lawful way to change it. The span that binds is the one that RFC 0109 T5 states and its in-force test expects. It also matches `spec/core/kernel.md` A3, which gives E0200 "at the call" for a void `push` used as a value. This ruling covers only the void-call span in RFC 0132 rule 1. It does not decide the callee-name span for any other E0200 case.

Implementers must:

- Report E0200 for a void call used as a value at the whole call: bytes from the callee's first byte to the closing `)`, with no fix.
- Write the RFC 0132 test `expr/call-void-e0200` (new, not in force) for `f(n Int)io{print n}main io{print f(1)}` expecting E0200 at bytes 33 to 37, the whole call `f(1)` in `main`. Do not use bytes 33 to 34.
- Keep `kernel/kc-void-value` as it is. Do not edit it.
- Designers: if the callee-name span is wanted instead, open an RFC that has an `Amends:` line naming RFC 0109 T5 and `kernel/kc-void-value` and the change, and that rewrites the test. This ruling does not decide that.

## 2026-12-28, issues #1421

Question: RFC 0124 (accepted) states its rule Y6 and its test plan with `put`, `ret` and `ex` (for example `put int(byte(65))` and `ret b`). RFC 0113 (accepted) renamed these to `print`, `return` and `example`, and the spec defines no `put`, `ret` or `ex` statement. Which holds for the spelling of these statements in RFC 0124?

governs: RFC 0113

retire: none. The `bytes/` test directory named in RFC 0124 is not on main, so no in-force test is retired or rewritten here.

Ruling: RFC 0113 governs the spelling. Its rules W1, W2 and W4 decide the keyword and statement spellings directly. RFC 0124 does not name RFC 0113 and does not address spelling, so it does not override W1; its own words are the ones RFC 0113 replaced. This ruling changes no rule of RFC 0124: it reads each `put` as `print`, each `ret` as `return` and each `ex` as `example`, the spellings in RFC 0113 W2. It adds no keyword and no form.

Implementers must:

- Write the output statement as `print` wherever RFC 0124 writes `put`, including rule Y6, its examples and its test sources. Write `return` for `ret` and `example` for `ex`.
- Lex `put`, `ret`, `ex` and `wh` as `IDENT` (2026-12-18 ruling; RFC 0113 W1). Do not give `put` the statement meaning in any compiler path.
- Read rule Y6's "any other `put` of a `Byte` is E0200" as "any other `print` of a `Byte` is E0200" (RFC 0109 P2 and RFC 0113 W2).
- Designers, optional: RFC 0124's text and test plan may be corrected to the RFC 0113 spellings by a later RFC that names RFC 0124 in its `Amends:` line. This ruling does not edit RFC 0124.

## 2026-12-29, issues #1438

Question: `spec/card.md` line 41 gives the reserved binding names as `Int`, `Bool`, `Byte`, `byte`, `int`, `input`, `arr`, `len`, `push` and function names, and omits `Text`, `line`, `at` and `more`. Kernel rules T1 (RFC 0128), M1 (RFC 0129) and A6 (RFC 0115) reserve `Text`, `line`, `at`, `more`, `arr`, `len` and `push`. Which list binds?

governs: RFC 0109 (B5, as amended by RFC 0114 I1), with RFC 0128 T1, RFC 0129 M1 and RFC 0115 A6

retire: none. The in-force `kernel/kc-reserved-byte`, `kernel/kc-reserved-byte-cap`, `kernel/kc-reserved-int` and `kernel/kc-reserved-int-lower` tests expect E0300 for `Byte`, `byte` and `int`, so those three stay reserved.

Ruling: The reserved set is the union of the accepted rules. Each of them adds names and none removes one, so no two disagree. The set is `Int`, `Bool`, `Byte`, `byte`, `int`, `input`, `Text`, `line`, `at`, `more`, `arr`, `len`, `push` and every function name. The card's list omits `Text`, `line`, `at` and `more`. The issue's remark that `Byte`, `byte` and `int` appear in no reserved-name rule is true of the spec core files only; RFC 0109 B5 reserves them and the in-force tests above expect it. This ruling adds no name. It says which accepted text binds.

Implementers must:

- Report E0300 at the new name when a binding, parameter or declaration takes any name in the set above (RFC 0109 B5 and F6, RFC 0114 I1, RFC 0128 T1, RFC 0129 M1, RFC 0115 A6).
- Lex these words as `IDENT`, not as keywords. No keyword is added (RFC 0104 rule 6).
- Designers: `spec/card.md` line 41 must list the set above. That is a spec edit and is not made by this ruling.

## 2026-12-30, issues #1446

Question: RFC 0127 (accepted) gives its `line()` test rows as `text-line/...`, and some are missing on main or filed under `rfc: 0128`. Do RFC 0127 and RFC 0128 disagree on `line()`?

governs: RFC 0128

retire: none. The `conformance/kernel/text-line-*.test` files are in force under RFC 0128 and are not retired or rewritten.

Ruling: They do not disagree on the rules. RFC 0127 L1 to L8 and RFC 0128 T8 to T11 give the same `line()` behaviour: the `io` effect and E0400 at `line` without it, reading up to the next LF with the LF consumed, a CR kept as data, a final line with no LF returned, the `input` trap when input is at its end before any byte, the `memory` trap, and the empty result after `input()` when the next byte is LF. RFC 0128 is later and states the rules in its own text, so it governs. RFC 0127 still stands, and its test rows still need tests. Which RFC a test is filed under is not a rule conflict. The `rfc:` line on the existing tests is not wrong about the rule they test.

Implementers must:

- Keep every `conformance/kernel/text-line-*.test` file as it is, with its `rfc: 0128` line.
- For each row of RFC 0127's test plan that has no test on main, add a new test with `rfc: 0127` and an `id` that is its path under `conformance/`. The `memory` row, `text-line/memory`, has no test on main, so the implementing PR adds it.
- Do not change the rule text of RFC 0127 or RFC 0128 for this.

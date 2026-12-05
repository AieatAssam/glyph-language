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

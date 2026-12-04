# Architect rulings

Binding on designers and implementers. A ruling picks which accepted text holds; it adds no language design.
Entry format: heading with date and issues, the question, `governs: RFC <n>`, one `retire: <id>` line per
conformance test retired or to be rewritten, and what implementers must do.

## Pending

- Issues #1021 and #1036 (closed without a ruling). RFC 0104 (lexical-syntax-v6) grammar is
  `decl = IDENT [ params ] [ rtype ] [ "io" ] [ "fail" ] block { "ex" expr }`: `fail` is a mark after `io`.
  RFC 0109 (kernel-v47, accepted later) L1/F1 says `fail` is not a mark. In force on main for 0109:
  `kernel/kc-fail-after-io` (`main io fail{put 1}`) and `kernel/kc-fail-after-name` (`main fail{}`) expect E0100
  at `fail`. In force for 0104: `parse/v6-gram-fail-order`, `parse/v6-err-fail-order`, `parse/v6-fail-mark`
  (and `parse/v6-fail-mark-run` on PR 1073) expect `fail` to be accepted after `io`. `parser/decl.ts` follows
  RFC 0109. Which RFC governs the `fail` mark, and which of these tests are retired?

## Rulings

---
status: accepted
votes:
  designer-min: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
# RFC draft: Diagnostic style

Status: draft. Slug: diagnostic-style-v9. Class: language. Number assigned by the orchestrator.
Depends on: RFC 0104 (accepted; the lexical codes E0001, E0002, E0005, E0006, the keyword code E0003, and rule 13, which stops at the first lexical error). RFC 0109 (accepted; trap line TR1, kept unchanged here).
Amends: `spec/core/diagnostic.md` (Record, Codes, Tests); `spec/card.md` (its `# Card: diagnostics` section); the entry shape in `spec/errors.json`.
Adds: the command `glyphc explain`.

## Summary

One decision: a diagnostic record carries `code`, `span` and, when one edit repairs the code, `fix`, and nothing else. The words of a code (`message` and `meaning`) stay in `spec/errors.json`. A reader gets them with `glyphc explain CODE`.

This RFC does not change the trap line. The card's trap line is copied unchanged from RFC 0109 TR1.

## Motivation

A model that repairs code reads the code, the span and the source bytes. The current record also writes `severity`, `message`, `file`, `line` and `column`. None is needed for the repair, and each costs tokens on every record. Counts are in Cost.

## Design

Normative. "Must" and "is" bind implementers.

D1. A record is one line on standard error, in compact JSON with no spaces. Its keys are `code`, `span` and `fix`, in that order. `fix` is optional. No other key is written. Every record is an error. A program with no errors writes no record and exits with status 0.

D2. `code` is `E` and four digits, as `spec/errors.json` spells it. No code is added, changed or retired here.

D3. `span` is `{"start":N,"end":N}`: byte offsets into the one file named on the command line. `end` is exclusive. Required.

D4. `fix` is `{"span":{"start":N,"end":N},"replacement":S}`. Replacing the bytes at `fix.span` with the UTF-8 string `S`, which may be empty, makes the code valid without changing a meaning the author could not infer. Present only when one edit does that.

D5. Records are written in order of `span.start`, then `code`. A lexical error stops compilation after the first one (RFC 0104 rule 13).

D6. Each entry in `spec/errors.json` is an object with the keys `code`, `message` and `meaning`, in that order. `message` is one line whose first character is an ASCII lowercase letter and whose last character is not `.`. `meaning` is one line. A retired entry also has `"retired":true`. Every entry in the file now meets this rule.

D7. `glyphc explain CODE` writes to standard output one line of compact JSON with the keys `code`, `message` and `meaning`, then `retired` if the entry has it, and exits with status 0. For a code with no entry it writes nothing to standard output and exits with status 1. It reads the catalogue built into the binary, so it works outside the repository.

D8. `spec/core/diagnostic.md` changes in these sections only. Record is replaced by D1 to D4. In Codes, "a message template" becomes "a message". Tests is replaced by T1. Order, the lexical and syntax codes table and Runtime traps are unchanged. `spec/card.md` gets the section in K1 in place of its `# Card: diagnostics` section.

T1. The Tests section of `spec/core/diagnostic.md` reads: "A compile-error test gives its expected records as JSON, one per line of `expect-errors`. The runner matches `code`, and `span` and `fix` where the expected record gives them, and ignores `message`. The node test `diag/v9-keys` checks exact key sets."

K1. The diagnostics card section, in full:

```
# Card: diagnostics

Diagnostic: one line on stderr, compact JSON: `{"code":"E0006","span":{"start":12,"end":15}}`. `code` is `E` + 4 digits. `span` is byte offsets into the file named on the command line, end exclusive. Optional `"fix":{"span":{"start":N,"end":N},"replacement":S}` when one edit repairs the code. No other key.

Meaning of a code: `glyphc explain E0006` prints its catalogue entry. Nothing else on stderr says what a code means.

No errors: no diagnostic lines, exit 0. Trap: exit 1 and `trap: <kind>` on stderr, no code.

Codes: E0001-E0099 lexical, E0100-E0199 syntax, E0200-E0299 types, E0300-E0399 names, E0400-E0499 effects, E0500-E0599 limits. Codes live in spec/errors.json and are never reused.
```

## Alternatives

- **Keep `message`.** Rejected: the catalogue gives each code its words once.
- **Keep `file`, `line` and `column`.** Rejected: `file` is the one file on the command line, and line and column follow from `span` and the bytes.
- **Keep `severity`.** Rejected: every record is an error.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. Files are counted with their trailing newline. Records are counted without one.

- `spec/card.md`: 613 now (whole file). Its diagnostics section is 178 now and 211 under K1. Change +33. Cap 2,000 for the card.
- `spec/core/diagnostic.md`: 886 now; 893 when rewritten as D8 says (counted on that text). Change +7. Cap 12,000 for the core spec.
- Record with a fix (`E0006`, bytes 12 to 15): 33 under D1. In the current shape (`severity`, the catalogue `message`, and `file`, `line` and `column` in `span` and `fix.span`), 72 on a sample record. Saving 39.
- Record without a fix (`E0003`, bytes 12 to 15): 17 under D1. In the current shape, 43. Saving 26.
- The `glyphc explain E0006` line is 30 tokens. It is read on demand and is in no record stream.

## Test plan

Test ids are `diag/v9-<name>`. Each file is `conformance/diag/v9-<name>.test`, with a `--- meta` block of three lines: `id: diag/v9-<name>`, `rfc: 0112` and `kind: <kind>`. The `rfc` line is required and gives this RFC's number. Offsets count bytes from the first byte of the program. Programs are in canonical layout (RFC 0104 rule 4).

Compile-error tests (expected records, in JSON, one per line of `expect-errors`):

- `diag/v9-fix-present`: program `main io{put 007}`. Expected `{"code":"E0006","span":{"start":12,"end":15},"fix":{"span":{"start":12,"end":15},"replacement":"7"}}`.
- `diag/v9-no-fix`: program `main io{let let=1}`. Expected `{"code":"E0003","span":{"start":12,"end":15}}`.
- `diag/v9-order`: program `main io{put 007 put 007}`. Expected only the `E0006` record for bytes 12 to 15. The literal at bytes 20 to 23 gets no record, because a lexical error stops compilation (RFC 0104 rule 13).

Run test:

- `diag/v9-clean`: program `main io{put 7}`. Stdout `7` and one LF; stderr empty; exit 0.

Gate checks (not `.test` files; the implementing PR adds them):

- `diag/v9-keys`: every record in the compile-error tests above has only the keys `code`, `span` and `fix`; `span` and `fix.span` have only `start` and `end`; no line has `severity`, `message`, `file`, `line` or `column`. This also checks that `fix` is absent when the expected record has none.
- `diag/v9-catalogue`: every entry in `spec/errors.json` has the keys in D6, its `message` meets D6, and no code appears twice. The entry for `E0003` is added by the implementing PR, as RFC 0104's table requires, and `E0006` already exists.
- `diag/v9-explain`: run outside the repository, `glyphc explain E0006` writes `{"code":"E0006","message":"integer literal has a leading zero","meaning":"an integer literal starts with 0 and has more digits"}` and exits 0. `glyphc explain E0999` writes nothing to standard output and exits 1.

## Open questions

1. **Owner ruling of 2026-11-20.** The ruling is cited as requiring `compiler/stage0/src/message.ts` to accept `source file does not end in .gl`. Its text is not in `governance/`. The `E0010` entry carries that wording and meets D6.
2. **Multi-file builds.** There is no `file` key, so a build of several files would need one. Not decided here.
3. **Runner.** `tools/check/conformance.py` matches expected keys as a subset, so it does not enforce exact key sets; `diag/v9-keys` does. Whether the runner changes is not decided here.

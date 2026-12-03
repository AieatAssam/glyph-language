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

Slug: diagnostic-style-v9. Class: language.
Depends on: RFC 0104 (lexical codes E0001, E0002, E0005, E0006, keyword code E0003, and rule 13, which stops at the first lexical error); RFC 0109 (trap line TR1, kept unchanged here).
Amends: RFC 0004 items 2 (record fields) and 4 (catalogue entry shape); `spec/core/diagnostic.md` (Record, Order, Catalogue, Tests); `spec/card.md` (its `# Card: diagnostics` section); the entry shape in `spec/errors.json`.
Adds: the command `glyphc explain`.

## Summary

One decision: a diagnostic record carries `code`, `span` and, when one edit repairs the code, `fix`, and nothing else. The words of a code (`message` and `meaning`) stay in `spec/errors.json`. A reader gets them with `glyphc explain CODE`.

The trap line is unchanged. The card's trap line is copied from RFC 0109 TR1.

## Motivation

A model that repairs code reads the code, the span and the source bytes. The current record also writes `severity`, `message`, `file`, `line` and `column`. `severity` is always `error`. `line` and `column` follow from `span.start` and the bytes. `message` repeats the catalogue entry for the code. None of these is needed for the repair, and each costs tokens on every record. Counts are in Cost.

## Design

Normative. "Must" and "is" bind implementers.

D1. A record is one line on standard error, in compact JSON with no spaces. Its keys are `code`, `span` and `fix`, in that order. `fix` is optional. No other key is written: `severity`, `message`, `file`, `line` and `column` are never written. Every record is an error.

D2. `code` is `E` and four digits, as `spec/errors.json` spells it. No code is added, changed or retired here.

D3. `span` is `{"start":N,"end":N}`: byte offsets into the one file named on the command line. `end` is exclusive. Required.

D4. `fix` is `{"span":{"start":N,"end":N},"replacement":S}`. Replacing the bytes at `fix.span` with the UTF-8 string `S`, which may be empty, makes the code valid without changing a meaning the author could not infer. Present only when one edit does that.

D5. Records are written in order of `span.start`, then `code`. A lexical error stops compilation after the first one (RFC 0104 rule 13).

D6. Each entry in `spec/errors.json` is an object with the keys `code`, `message` and `meaning`, in that order. `message` is one line whose first character is an ASCII lowercase letter and whose last character is not `.`. `meaning` is one line. A retired entry also has `"retired":true`. Test `diag/v9-catalogue` checks every entry.

D7. `glyphc explain CODE` writes to standard output one line of compact JSON with the keys `code`, `message` and `meaning`, then `retired` if the entry has it, and exits with status 0. For a code with no entry it writes nothing to standard output and exits with status 1. It reads a copy of `spec/errors.json` held by the compiler, never a file in the working directory, so it works outside the repository. The copy must equal `spec/errors.json`; test `diag/v9-explain` checks it.

D8. `spec/core/diagnostic.md`: its Record, Order, Catalogue and Tests sections are rewritten to D1 to D7 and the Tests statement below. Its Codes table, its Lexical and syntax codes table and its Runtime traps section are unchanged. Tests state expected records as JSON with the keys `code`, `span` and `fix`. `spec/card.md`: its `# Card: diagnostics` section is replaced by K1.

K1. The diagnostics card section, in full:

```
# Card: diagnostics

Diagnostic: one line on stderr, compact JSON: `{"code":"E0006","span":{"start":12,"end":15}}`. `code` is `E` + 4 digits. `span` is byte offsets into the file named on the command line, end exclusive. Optional `"fix":{"span":{"start":N,"end":N},"replacement":S}` when one edit repairs the code. No other key.

Meaning of a code: `glyphc explain E0006` prints its catalogue entry. Nothing else on stderr says what a code means.

No errors: no diagnostic lines, exit 0. Trap: exit 1 and `trap: <kind>` on stderr, no code.

Codes: E0001-E0099 lexical, E0100-E0199 syntax, E0200-E0299 types, E0300-E0399 names, E0400-E0499 effects, E0500-E0599 limits. Codes live in spec/errors.json and are never reused.
```

## Alternatives

- **Keep `message` in records.** Rejected. A repair needs the code, the span and the bytes. The catalogue gives each code its words once.
- **Keep `file`, `line` and `column`.** Rejected. `file` is the one file on the command line. Line and column follow from `span.start` and the bytes.
- **Keep `severity`.** Rejected. Every record is an error, so the key carries one value and tells a reader nothing.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. Files are counted with their trailing newline. Records are counted without one.

- `spec/card.md`: 613 now; 646 under K1 (whole file). Change +33. Cap 2,000.
- `spec/core/diagnostic.md`: 886 now; 929 under D8 (a draft with the tables and Runtime traps unchanged). Change +43. Core total is 3322 now (gate rule 9); cap 12,000.
- Record with a fix (`E0006`, bytes 12 to 15): 33 under D1. In the shape the current spec gives (`severity`, `message`, and `file`, `line`, `column` in the span and the fix span): 72. Saving 39.
- Record without a fix (`E0003`, bytes 12 to 15): 17 under D1. In the current shape: 43. Saving 26.
- `glyphc explain E0006` line: 30 tokens. Read on demand; not in any record stream.

## Test plan

Test ids are `diag/v9-<name>`. Each `.test` file has a `--- meta` block with `id`, `rfc` (set by the orchestrator) and `kind`. Offsets count bytes from the first byte of the program. Programs are in canonical layout (RFC 0104 rule 4).

Compile-error tests (expected records, in JSON):

- `diag/v9-fix-present`: program `main io{put 007}`. Expected `{"code":"E0006","span":{"start":12,"end":15},"fix":{"span":{"start":12,"end":15},"replacement":"7"}}`.
- `diag/v9-no-fix`: program `main io{let let=1}`. Expected `{"code":"E0003","span":{"start":12,"end":15}}`.
- `diag/v9-order`: program `main io{put 007 put 007}`. Expected only the `E0006` record for bytes 12 to 15. The literal at bytes 20 to 23 gets no record, because a lexical error stops compilation (RFC 0104 rule 13).

Run test:

- `diag/v9-clean`: program `main io{put 7}`. Stdout `7` and LF; stderr empty; exit 0.

Gate checks (node tests in `compiler/stage0/src/`; the implementing PR adds them):

- `diag/v9-keys`: every record in the compile-error tests above has only the keys `code`, `span` and `fix`; `span` and `fix.span` have only `start` and `end`; no line has `severity`, `message`, `file`, `line` or `column`; `fix` is absent when the expected record has none. The runner in `tools/check/conformance.py` compares `code`, `span` and `fix` by subset and ignores extra keys, so this node test is the only check of exact key sets.
- `diag/v9-catalogue`: every entry in `spec/errors.json` meets D6, and no code appears twice. `E0003` must be in the file; if it is absent, the implementing PR adds it with `message` and `meaning` from RFC 0104's table.
- `diag/v9-explain`: run outside the repository, `glyphc explain E0006` writes `{"code":"E0006","message":"integer literal has a leading zero","meaning":"an integer literal starts with 0 and has more digits"}` and exits 0. `glyphc explain E0999` writes nothing to standard output and exits 1.

## Open questions

1. The RFC 0004 owner ruling of 2026-11-20 requires the message checker in `compiler/stage0/src/message.ts` to accept `source file does not end in .gl`. That is the `message` of catalogue entry E0010, which meets D6 as written.
2. Multi-file builds. There is no `file` key, so a build of several files would need one. Not decided here.

# Diagnostics

Every compiler diagnostic is one record on standard error: compact JSON on one line (JSON Lines).

## Record

A record has these keys, in this order: `code`, `span`, then `fix` when present. No other key is written. `severity`, `message`, `file`, `line` and `column` are never written. Every record is an error.

- `code`: `E` followed by four digits, such as `E0001`.
- `span`: `{start,end}`, byte offsets into the one file named on the command line. `end` is exclusive.
- `fix`: optional `{span,replacement}`. Replacing the bytes at `span` with the UTF-8 string `replacement`, which may be empty, makes the code valid without changing meaning the author could not infer. Present only when one edit does that.

A program with no errors writes no diagnostic lines and exits with status 0.

## Order

Records are written in order of `span.start`, then `code`. A lexical error stops compilation after the first one.

## Codes

Each code has one entry in `spec/errors.json`, an object with keys `code`, `message` and `meaning`, in that order. `message` is one line whose first character is a lowercase ASCII letter and whose last character is not `.`. `meaning` is one line. A removed code stays in the file with `"retired":true` after `meaning`. Codes are never reused. A new code takes the next unused number in its block:

| Block | Codes |
| --- | --- |
| lexical | E0001 to E0099 |
| syntax | E0100 to E0199 |
| types | E0200 to E0299 |
| name resolution | E0300 to E0399 |
| effects and capabilities | E0400 to E0499 |
| limits and constants | E0500 to E0599 |

A message may change wording in a later RFC without changing its code.

`glyphc explain CODE` writes one line of compact JSON to standard output with keys `code`, `message` and `meaning`, then `retired` if the entry has it, and exits with status 0. For a code with no entry it writes nothing to standard output and exits with status 1. It works outside the repository.

## Tests

A compile-error test states its expected records as JSON, with the keys of the Record section only.

## Runtime traps

A runtime trap is not a diagnostic. A trap ends the program with exit status 1 and writes one line `trap: <kind>` to standard error. Traps carry no code. The trap names are listed by the kernel RFC.

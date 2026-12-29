---
status: accepted
votes:
  designer-min: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: byte-read
Amends: RFC 0114 (input): I8, which says only `input` reads standard input, and I1, the reserved names, as RFC 0109 B5 and F6 extend them. RFC 0129 (input-more): M8, the same rule for `more`. The kernel card in `spec/card.md`: one line after the `input` line.

## Summary

One built-in, `getc()`, reads the next byte of standard input as an `Int` from 0 to 255, or -1 at end of input. It never traps.

## Motivation

The dev findings have 180 first attempts. 25 stop with E0001 at a reply that is a refusal, not a program. The three quoted refusals say the language "has no text or character type", and that the task cannot be written from the spec. The language gives a program no way to look at one character of its input:

- `input()` reads whole integers only (RFC 0114 I1, I3).
- `line()` reads a line as a `Text` (RFC 0127), and `Text` may only be the argument of `put` (RFC 0128).
- `more()` only tells whether input remains (RFC 0129).

So a task that counts, matches or transforms the characters of its input has no program to write. The E0002 sample programs show the same assumption: they read `c=input()` and test `c!=10` and `c>=48`, which is byte input the language does not have.

The largest cause, E0002 (56 programs), is not proposed here. RFC 0121 (`layout-lenient`) is accepted and removes the strict gap rule. The findings do not name the task behind each of the 25 refusals, so this RFC claims only that character input is the missing capability the quoted refusals name.

## Design

Normative. Each rule binds implementers.

G1. `getc()` is a built-in call of type `Int` with no arguments. Each call reads one byte from standard input (WASI preview 1 `fd_read` on descriptor 0) and returns its value, 0 to 255. When no byte remains, it returns -1. A call never traps. It skips nothing: space, tab, CR and LF are returned as their values.

G2. `getc()` has the `io` effect, as RFC 0114 I2 gives `input()`. A call from a function without `io`, or from an example, is E0400 at `getc`.

G3. `getc` is a reserved name, as `input` is (RFC 0114 I1). A binding, parameter or declaration named `getc` is E0300 at the name. `getc` used without `()` is E0301 at the name.

G4. All reads share one position in standard input. `getc`, `input` (RFC 0114), `more` (RFC 0129) and `line` (RFC 0127) each start where the previous one stopped, and each consumes exactly the bytes it reads. A byte that `getc` returns is consumed.

G5. RFC 0114 I8 and RFC 0129 M8 are amended: standard input is read only by `input`, `more`, `line` and `getc`.

G6. `getc` returns `Int`, not `Byte`, so that -1 can mark the end. No new diagnostic code and no new trap kind is added.

Card (`spec/card.md`, kernel block). One line after `Any function may trap, and input() may trap input. No mark says so.`:

`getc(): Int io. Next byte of standard input, 0 to 255; -1 at end. Skips nothing; never traps.`

## Alternatives

- **Name `byte()`.** Rejected. `byte` is the conversion function of RFC 0024, so the name is taken.
- **`getb() Byte` that traps at end.** Rejected. A trap at end forces a count first (RFC 0114 I6), and a character stream has no count.
- **A reader plus `more()` to test end.** Rejected. It is two decisions, and `more()` skips the bytes a byte reader must return (RFC 0129 M3).
- **Return -1 at end (chosen).** RFC 0114 I6 rejects a sentinel for `input()` because every `Int` is a valid integer input. A byte has no value -1, so the sentinel is unambiguous here.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`:

| program | tokens under this RFC | tokens in force |
|---|---|---|
| `main io{put getc()}` | 7 | not expressible (no byte read) |
| `main io{var c=getc()while c!=-1{put c c=getc()}}` (echo bytes) | 20 | not expressible |
| `main io{put input()}` (RFC 0114, for comparison) | 6 | 6 |

Card line: 32 tokens added to `spec/card.md`. Core spec: adds G1 to G6, 304 tokens, counted on the rule text as written in this RFC. The core spec is not over its 12,000-token cap by this change (its current total is not measured here).

## Test plan

Run tests:

- `getc/echo-bytes`: `main io{var c=getc()while c!=-1{put c c=getc()}}`. stdin `ab` LF. stdout `97` LF `98` LF `10` LF. exit 0.
- `getc/eof`: `main io{put getc()}`. stdin empty. stdout `-1` LF. exit 0.
- `getc/range`: `main io{put getc()}`. stdin one byte 0xFF. stdout `255` LF. exit 0.
- `getc/no-skip`: `main io{put getc()put getc()}`. stdin SPACE TAB. stdout `32` LF `9` LF. exit 0.
- `getc/after-input`: `main io{put input()put getc()}`. stdin `12` SPACE. stdout `12` LF `32` LF. exit 0. Shows that `input()` leaves the byte that ends its integer.

Compile-error tests:

- `getc/err-no-io`: `f Int{ret getc()}main io{put f()}`. E0400 at bytes 10 to 14.
- `getc/err-value`: `main io{put getc}`. E0301 at bytes 12 to 16.
- `getc/err-reserved`: `main io{let getc=1}`. E0300 at bytes 12 to 16.

No existing conformance test uses the name `getc`, so no test is altered (`alters_tests` is not set).

---
status: rejected
votes:
  designer-min: approve
  designer-prag: approve
  impl-1: reject
  impl-2: reject
  tester: reject
---
# RFC draft: `put` takes a list of values on one line

Class: language
Slug: put-list
Amends: RFC 0128 (text-values), rule T10 (`put e` takes one expression); the `stmt` production of RFC 0104 for `put`; the `put` line of `spec/card.md`.
Depends on: RFC 0104 (comma token, rule 10), RFC 0126 (`put` of a Bool is E0200), RFC 0128 (`Text` values).
Meaning of every form here is given by RFC 0128 with this RFC applied. Codes: `spec/errors.json`.

## Summary

`put` takes one or more expressions separated by commas. Each is an `Int` or a `Text` value. The values are written in order with no separator, then one LF. A program can print a label and a number on one line. No new token, keyword, trap or error code is added.

## Motivation

Open user issue #1330: "Card gives no way to print a label and a number on one line." Today `put` takes one expression and writes it then an LF (RFC 0128 T10). RFC 0122 rejects `+` on text, and two `put` statements print two lines. So no program can print a label and a number on one line, and the card gives no way to do it.

The findings show 53 of 180 first attempts stopped at E0001, where the model replied in prose instead of a program. Accepted RFCs 0114, 0122, 0126, 0127 and 0128 address most of those. The findings do not count the label-and-number refusals separately, so this RFC does not claim a count for them. It removes the one output gap that no accepted RFC covers. Expected change: prose refusals whose reason is that a line cannot hold a label and a value fall to zero.

## Design

Normative. Each rule binds implementers. These replace rule T10 of RFC 0128 and the `put` production of RFC 0104.

P1. **Form.** `put` is followed by one or more expressions separated by `,`. The grammar is `"put" expr { "," expr }`. A comma inside parentheses of a call belongs to the call and does not separate `put` arguments.

P2. **Types.** Each expression is `Int` or `Text`. A `Bool` expression is E0200 at that expression (RFC 0126). Each argument follows RFC 0128 T10 for its type.

P3. **Output.** All expressions are evaluated first, left to right. Then the values are written in order: an `Int` in decimal with a leading `-` if negative, and a `Text` as its bytes (RFC 0109 P2). There is no separator. Then one LF is written. A trap in any expression means nothing is written by that `put`.

P4. **Errors.** A trailing comma, or a comma with no expression before it, is E0100 at the token that follows it. An empty `put` is E0100 as before.

P5. **Card.** The `put` line of `spec/card.md` reads `put e{,e}: Int or Text values, written in order, then LF.`

## Alternatives

- **Text concatenation with `+`.** Rejected. RFC 0122 rejects it because it creates bytes and needs an allocator decision first. This RFC writes each value directly and creates no bytes.
- **A separate built-in that formats an Int as Text.** Rejected. It still needs concatenation or a second `put` to share a line.
- **A second statement that writes without LF, with `put` ending the line.** Rejected. It adds a statement form with a second way to end a line, and it needs a rule for output left open at end of program (principle 1).
- **Keep one expression and tell models to use two `put`s.** Rejected. Two `put` statements print two lines, so the output is wrong.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`:

- Example under this RFC: `main io{put"n=",5}`, 9 tokens. Output `n=5` LF.
- Example under the RFC in force: `main io{put"n="put 5}`, 11 tokens. Output `n=` LF `5` LF, which is the wrong output. Nothing in force gives the one-line form.
- Example under this RFC with input: `main io{let n=input() put"n=",n}`, 13 tokens. Under the RFC in force the same output takes `main io{let n=input() put"n=" put n}`, 14 tokens, and prints two lines.
- Grammar line `"put" expr`: 4 tokens. This RFC makes it `"put" expr { "," expr }`: 8 tokens.
- Card line `put e: Int or Text; writes its bytes, then LF.`: 14 tokens. This RFC makes it `put e{,e}: Int or Text values, written in order, then LF.`: 18 tokens.

The core spec grows by one production (+4 tokens of grammar). The card grows by 4 tokens. No other line changes.

## Test plan

Each name is a conformance test under `conformance/kernel/`. Each program is in canonical layout (RFC 0104 rule 4 as amended by RFC 0121).

- `put-list-two` (run): `main io{put"n=",5}`. Output `n=5` LF. Exit 0.
- `put-list-mixed` (run): `main io{put 1,"a",2}`. Output `1a2` LF. Exit 0.
- `put-list-order` (run): stdin `3` LF. `main io{let n=input() put n,"x",n}`. Output `3x3` LF. Exit 0.
- `put-list-trap-nothing` (run): `main io{put"a",at("",0)}`. Stdout is empty. The program traps `index` under the trap rules in force.
- `put-list-bool` (compile-error): `main io{put 1,true}`. E0200 at `true`.
- `put-list-trailing` (compile-error): `main io{put 1,}`. E0100 at `}`.

Existing `put` tests are unchanged. No existing test uses a comma in `put`, so no expected result changes and no test is rewritten.

## Open questions

- None that block implementation. Whether `Bool` joins the list is for a later RFC, because RFC 0126 decided that `put` of a Bool is E0200.

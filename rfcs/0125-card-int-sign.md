---
status: accepted
votes:
  designer-prag: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: card-int-sign
Amends: none. Restates RFC 0109 E2 in the `Int` line of `spec/card.md`.
Meaning is given by RFC 0109 (accepted). Codes: `spec/errors.json`.

## Summary

The kernel card does not say how `/` and `%` round or take sign for negative `Int` operands. This RFC adds that rule to the card's `Int` line. The rule itself is RFC 0109 E2 and does not change. No construct, token, code or trap kind is added.

## Motivation

Issue #1298 reports that the card does not say how `/` and `%` round or take sign for negative operands. A model that cannot read the rule has to guess. A wrong guess compiles, runs and prints a wrong number; no diagnostic is raised, so the model gets no repair signal.

The benchmark findings in this session do not list a first attempt that failed on this point, so this RFC makes no claim about pass1. It removes a guess from the card, which is the card-gap case the designer brief names.

## Design

Normative.

1. The `Int:` line of `spec/card.md` reads exactly:

   `Int: 64-bit. + - * unary - trap overflow; / % truncate toward zero, % takes left sign, zero divisor traps; MIN/-1 traps overflow; MIN%-1 is 0.`

2. No other line of the card changes. The grammar, the checker and RFC 0109 do not change.
3. The rule the line states is RFC 0109 E2. `/` truncates toward zero. `%` has the sign of its left operand, so `-7%3` is `-1` and `7%-3` is `1`. A zero divisor traps `divide-by-zero`, as the card's Trap line already names.

## Alternatives

- **Floor division and modulo with the sign of the right operand.** Rejected. It changes RFC 0109 E2 and needs its own RFC. The findings show no failure that it would avoid.
- **Leave the card as it is.** Rejected. Issue #1298 asks for the rule, and RFC 0109 already decides it.
- **Longer wording: `/` and `%` truncate toward zero; `%` takes the sign of the left operand.** Rejected on cost. The counter gives 49 tokens for the whole `Int` line in that form, against 42 for the chosen form. The two say the same thing.

## Cost

Counted with `tools.check.tokens`:

- Current `Int:` line: 34 tokens.
- Proposed `Int:` line (Design 1): 42 tokens. Change: +8 tokens.
- Whole card: 859 tokens now, 867 after this change. The cap is 2,000.
- Core spec (`spec/core`): no change.
- Example programs: no construct changes, so no program's token count changes.

## Test plan

- `kernel/card-int-sign` (run): `main io{put -7/2 put -7%3 put 7%-3}`. stdout is `-3` LF `-1` LF `1` LF, exit 0. Covers truncation of `/`, the sign of `%` for a negative left operand, and the sign of `%` for a negative right operand.
- `kernel/card-int-sign-type` (compile-error): `main io{put -7%3 and true}`. E0200 on the `Int` operand of `and`. Covers that `%` yields `Int`, so the rule adds no new type.

## Open questions

- Whether `put` accepts `Bool` (issue #1299) is not decided here. RFC 0120 and RFC 0122 leave it open.

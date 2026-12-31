# Benchmark findings

Dev fitness: 49.5982

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.8571 | 0.954 |
| pass1 | 0.3667 | 0.9167 |
| pass3 | 0.4611 | 0.9556 |
| read | 0.9277 | 0.7587 |
| repair | 0.1 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 82.9766 (totals only)

## Most common diagnostics

- UNKNOWN: 173
- E0302: 72
- E0001: 36
- E0202: 11
- E0100: 3
- E0400: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 66 programs.
- E0302: 25 programs. no main function
- E0001: 12 programs. invalid byte or character in source
  - `I can't write a correct program for this task in Glyph as specified, so I won't put a code block here.\n\nT`
  - `I can't write a correct Glyph program for this task. The spec rules it out in two places:\n\n1. **No way to`
  - `I can't write a correct program for this task in Glyph as specified, so I'm not returning a code block.\n\n`
- E0202: 5 programs. example is false or traps
  - ` 1\n  }\n  return n\n} example count(\"a,b,c\") == 3\n\nmain io {\n  while more() {\n    print count(line())\n  }\n}`
  - `+1\n  }\n  return n\n} example fields(\"a,b,c\")==3\n\nmain io {\n  while more() {\n    let t=line()\n    print fields(t)\n  }\n}`
  - ` + 1 }\n  return n\n} example count(\"abcd efgh ij\") == 2\n\nmain io {\n  let s = line()\n  print count(s)\n}`
- E0400: 1 programs. io effect in a function without io
  - `ine Int {\n  let t = line()\n  var s = 0\n  var cur = 0\n  var has = false\n  var neg = false\n  var i = 0\n  while i <= len(t)`
- E0100: 1 programs. unexpected token
  - `zeros()[Int] {\n  var z = arr()\n  var j = 0\n  while j < 10 {\n    push(z, 0)\n    j = j + 1\n  }\n  return z\n}\n`

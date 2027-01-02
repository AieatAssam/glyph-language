# Benchmark findings

Dev fitness: 49.7285

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.8718 | 0.9655 |
| pass1 | 0.3556 | 0.9167 |
| pass3 | 0.4611 | 0.9611 |
| read | 0.9398 | 0.7717 |
| repair | 0.1091 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.3414 (totals only)

## Most common diagnostics

- UNKNOWN: 174
- E0302: 70
- E0001: 37
- E0202: 10
- E0100: 7
- E0303: 1
- E0300: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 65 programs.
- E0302: 23 programs. no main function
- E0001: 15 programs. invalid byte or character in source
  - `total(s Text)Int {\n\tvar total = 0\n\tvar val = 0\n\tvar neg = false\n\tvar inNum = false\n\tvar i = 0\n\twhile i < len(s) {\n\t\tlet`
  - `I can't write this program in Glyph as the kernel is specified, so I'm not providing a code block.\n\nThe t`
  - `I can't write a correct program for this task in Glyph as specified, so I haven't included a code block.\n`
- E0202: 5 programs. example is false or traps
  - `+1\n  }\n  return n\n} example vowels(\"Glyph Rules\")==2\n\nmain io {\n  while more() {\n    print vowels(line())\n  }\n}`
  - `+1\n  }\n  return n\n}\nexample count(\"aEiOu\")==5\n\nmain io {\n  while more() {\n    let s=line()\n    print count(s)\n  }\n}`
  - ` }\n  return total\n} example value(\"MCMXCIV\") == 1994\n\nmain io {\n  let s = line()\n  print value(s)\n}`
- E0303: 1 programs. assignment to a let or parameter
  - ` return i\n    }\n    i = i + 1\n  }\n  return i\n}\n\nnameCode(s Text, from Int, to Int) Int {\n  var c = 0\n  var i = from\n  wh`
- E0100: 1 programs. unexpected token
  - ` = i + 1\n  }\n}\n\ndie() io {\n  print \"error\"\n  let z = 0\n  print 1 / z\n}\n\nmain io {\n  if not more() {\n    die()\n  }\n  let `

# Benchmark findings

Dev fitness: 50.4415

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.85 | 0.9885 |
| pass1 | 0.3889 | 0.9111 |
| pass3 | 0.4778 | 0.95 |
| read | 0.936 | 0.7602 |
| repair | 0.0971 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.1219 (totals only)

## Most common diagnostics

- UNKNOWN: 158
- E0302: 68
- E0001: 40
- E0100: 8
- E0202: 8
- E0300: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 60 programs.
- E0302: 25 programs. no main function
- E0001: 12 programs. invalid byte or character in source
  - `I can't write a correct program for this task in Glyph as specified, so I'm not providing a code block.\n\n`
  - `I can't write this program in Glyph as the cards define it, so I'm not giving a code block.\n\nThe problem `
  - `I can't write a correct program for this task in Glyph as the spec defines it, so I won't give you a code`
- E0202: 3 programs. example is false or traps
  - `\n  }\n  return 0-s\n} example digits(-1234)==10\n\nmain io{\n  let x=input()\n  print digits(x)\n}`
  - ` }\n  return count\n} example count_long(\"ab abcd\") == 1\n\nmain io {\n  let s = line()\n  print count_long(s)\n}`
  - ` }\n  return total\n} example roman(\"MCMXCIV\") == 1994\n\nmain io {\n  print roman(line())\n}`
- E0100: 3 programs. unexpected token
  - `cur) }\n  }\n}\n\nmain [io] {\n  let s=line()\n  var vals=arr()\n  parse(s, vals)\n  var i=0\n  var zero=false\n  while i<len(vals`
  - ` = d + 1\n    } else if at(s,i) == 41 {\n      d = d - 1\n    }\n    if d < 0 {\n      ok = false\n    }\n    i = i + 1\n  }\n  i`
  - ` neg = 1\n    } else if c >= 48 and c <= 57 {\n      if innum == 0 {\n        innum = 1\n        cur = 0\n      }\n      cur =`

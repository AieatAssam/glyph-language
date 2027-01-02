# Benchmark findings

Dev fitness: 48.1444

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.8293 | 0.977 |
| pass1 | 0.3611 | 0.9 |
| pass3 | 0.4333 | 0.95 |
| read | 0.9423 | 0.7778 |
| repair | 0.0367 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 82.9368 (totals only)

## Most common diagnostics

- UNKNOWN: 179
- E0302: 67
- E0001: 40
- E0202: 16
- E0300: 1
- E0100: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 63 programs.
- E0302: 25 programs. no main function
- E0001: 14 programs. invalid byte or character in source
  - `I can't write this program in Glyph as the card defines it, so I haven't given a code block.\n\nThe missing`
  - `I can't write this program in Glyph as specified, so I'm not providing a code block.\n\nThe obstacle is out`
  - `I can't write this program in Glyph as specified, so I haven't included a code block.\n\nThe task needs eac`
- E0202: 7 programs. example is false or traps
  - ` 1\n  }\n  return n\n} example fields(\"a,b,c\") == 3\n\nmain io {\n  while more() {\n    print fields(line())\n  }\n}`
  - ` }\n  return count\n}\nexample wc(\"one two three four\")==2\n\nmain io{\n  let s=line()\n  print wc(s)\n}`
  - ` 1\n  }\n  return n\n} example vowels(\"Hello World\") == 3\n\nmain io {\n  while more() {\n    let s = line()\n    print vowels(s`

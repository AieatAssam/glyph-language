# Benchmark findings

Dev fitness: 48.8906

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.8684 | 0.977 |
| pass1 | 0.3667 | 0.9056 |
| pass3 | 0.4278 | 0.9611 |
| read | 0.9286 | 0.789 |
| repair | 0.0667 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.3832 (totals only)

## Most common diagnostics

- UNKNOWN: 178
- E0302: 65
- E0001: 38
- E0202: 16
- E0400: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 63 programs.
- E0302: 25 programs. no main function
- E0001: 11 programs. invalid byte or character in source
  - `I can't write this program in Glyph as specified, so I haven't produced a code block.\n\nThe task needs to `
  - `I can't write this program in Glyph as specified, so I haven't included a code block. The kernel has no w`
  - `I can't write a correct Glyph program for this task, so I'm not giving you a code block.\n\nThe spec doesn'`
- E0202: 6 programs. example is false or traps
  - ` 1\n  }\n  return n\n} example count(\"a,b,c\") == 3\n\nmain io {\n  while more() {\n    print count(line())\n  }\n}`
  - `+1\n  }\n  return n\n} example count(\"Hello World\")==3\n\nmain io {\n  while more() {\n    print count(line())\n  }\n}`
  - ` 1\n  }\n  return n\n} example count(\"hello\") == 2\n\nmain io {\n  while more() {\n    let s = line()\n    print count(s)\n  }\n}`

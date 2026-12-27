# Benchmark findings

Dev fitness: 49.234

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.9091 | 0.954 |
| pass1 | 0.3611 | 0.9111 |
| pass3 | 0.4111 | 0.95 |
| read | 0.9324 | 0.7953 |
| repair | 0.0808 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.3034 (totals only)

## Most common diagnostics

- UNKNOWN: 154
- E0302: 62
- E0001: 43
- E0202: 8
- E0100: 3

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 53 programs.
- E0302: 22 programs. no main function
- E0001: 19 programs. invalid byte or character in source
  - `I can't write this program in Glyph as specified, so I'm not giving a code block.\n\nThe task needs to prin`
  - `I can't write this program in Glyph as the language is specified, so I won't give you a code block that w`
  - `I can't write this program in Glyph as the kernel card defines it, so I'm not providing a code block.\n\nTh`
- E0202: 4 programs. example is false or traps
  - ` return total+cur\n} example rowsum(\"1,2,3\")==6 and rowsum(\"10, 20\")==30\n\nmain io {\n  while more() {\n    let t=line()\n   `
  - `\ni=i+1\n}\nreturn n\n} example count(\"education\")==5\n\nmain io{\nwhile more(){\nlet s=line()\nprint count(s)\n}\n}`
  - ` }\n  return total\n} example roman(\"MCMXCIV\") == 1994\n\nmain io {\n  let s = line()\n  print roman(s)\n}`
- E0100: 1 programs. unexpected token
  - `hile i >= 0 {\n      // no way to emit at(s, i) without a newline\n      i = i - 1\n    }\n  }\n}`

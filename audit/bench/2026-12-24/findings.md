# Benchmark findings

Dev fitness: 37.5249

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.9 | 0.9655 |
| pass1 | 0.15 | 0.9111 |
| pass3 | 0.1611 | 0.9556 |
| read | 0.8276 | 0.7878 |
| repair | 0.0 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.3609 (totals only)

## Most common diagnostics

- UNKNOWN: 84
- E0001: 59
- E0200: 25
- E0302: 20
- E0100: 7
- E0400: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- E0001: 30 programs. invalid byte or character in source
  - `I can't write this program in Glyph as specified, so I'm not providing a code block.\n\nThe language can't `
  - `I can't write this program in Glyph as the card specifies, so I won't provide a code block that would onl`
  - `I can't write this program faithfully in Glyph as the spec defines it, so I won't submit a program that o`
- UNKNOWN: 28 programs.
- E0302: 9 programs. no main function
- E0200: 4 programs. type mismatch
  - `put()\n  let n = len(s)\n  var counts = arr()\n  var j = 0\n  while j <= n {\n    push(counts, 0)\n    j = j + 1\n  }\n  var wl `
  - `put()\n  let n = len(a)\n  if n == 0 {\n    print \"error\"\n    let z = arr()\n    print z[0]\n  }\n  var i = 1\n  while i < n {\n`
  - `= 0\n  while i < len(a) {\n    let c = a[i]\n    if c == 32 or c == 10 {\n      if run > 3 { cnt = cnt + 1 }\n      run = 0\n `
- E0100: 2 programs. unexpected token
  - `readint() Int {\nvar c=input()\nwhile c<48 or c>57 { c=input() }\nvar n=0\nwhile c>=48 and c<=57 { n=n*10+c-48 c`
  - `turn v\n}\n\nread_line() [Int] io {\n  var a = arr()\n  var c = input()\n  while c != 10 and c != -1 {\n    push(a, c)\n    c = `

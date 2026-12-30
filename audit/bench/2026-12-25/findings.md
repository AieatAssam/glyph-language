# Benchmark findings

Dev fitness: 38.7021

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.977 |
| pass1 | 0.1444 | 0.9056 |
| pass3 | 0.1556 | 0.9556 |
| read | 0.8393 | 0.7703 |
| repair | 0.0149 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.0476 (totals only)

## Most common diagnostics

- UNKNOWN: 74
- E0001: 62
- E0200: 32
- E0302: 20
- E0100: 10
- E0400: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 29 programs.
- E0001: 23 programs. invalid byte or character in source
  - ````\nmain io {\n  var p = arr()\n  push(p,1)\n  push(p,3)\n  push(p,3)\n  push(p,9)\n  push(p,1)\n  push(p,1`
  - `I can't write this program faithfully in Glyph as the spec defines it, so I haven't written one.\n\nThe tas`
  - `I can't write this program correctly in Glyph as the spec defines it, so I haven't produced a code block.`
- E0302: 7 programs. no main function
- E0100: 4 programs. unexpected token
  - `readnum() Int io {\nvar c=input()\nwhile c>=0 and (c<48 or c>57) {\nc=input()\n}\nvar n=0\nwhile c>=48 and c<=57 {`
  - `readnum()Int{\n  var n=0\n  var c=input()\n  while c<48 or c>57 {\n    c=input()\n  }\n  while c>=48 and c<=57 {\n `
  - `  return b\n}\n\nmain [io]{\n  let n=input()\n  print climb(n)\n}`
- E0200: 4 programs. type mismatch
  - `= 0\n  while i < len(a) {\n    var j = i + 1\n    while j < len(a) {\n      if a[i] + a[j] == 10 {\n        count = count + 1`
  - `ut()\n  if has_digit(w){\n    print \"error\"\n    let z=w[len(w)]\n  }\n  var i=len(w)\n  while i>0{\n    i=i-1\n    print w[i]\n `
  - `= 0\n  while i < len(s) {\n    let c = s[i]\n    if c == 43 {\n      total = total + sign * term\n      term = 0\n      sign =`

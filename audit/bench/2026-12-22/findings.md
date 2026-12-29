# Benchmark findings

Dev fitness: 35.8485

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.8182 | 0.9655 |
| pass1 | 0.15 | 0.9111 |
| pass3 | 0.1667 | 0.95 |
| read | 0.7667 | 0.7895 |
| repair | 0.0 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.3306 (totals only)

## Most common diagnostics

- UNKNOWN: 74
- E0001: 56
- E0302: 26
- E0200: 22
- E0100: 5
- E0400: 2
- E0300: 1
- E0301: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- E0001: 21 programs. invalid byte or character in source
  - ````glyph\nmain io {\n  let n = input()\n  let ops = arr()\n  let args = arr()\n  var i = 0\n  while i < n `
  - `I can't write this program faithfully in Glyph as the spec defines it, so I won't output a code block.\n\nT`
  - `I can't write this program in Glyph as the card defines it, so I haven't produced a code block.\n\nThe lang`
- UNKNOWN: 17 programs.
- E0302: 10 programs. no main function
- E0200: 4 programs. type mismatch
  - `put()\n  let n = len(s)\n  var i = 0\n  var k = 0\n  var inkey = 1\n  while i < n {\n    if inkey == 1 {\n      if s[i] == 61 {`
  - `input()\n  let n=len(a)\n  var c=0\n  var i=0\n  while i<n {\n    var j=i+1\n    while j<n {\n      if a[i]+a[j]==10 {\n        `
  - `= 0\n  while i < len(s) {\n    if s[i] >= 48 and s[i] <= 57 {\n      bad = true\n    }\n    i = i + 1\n  }\n  if bad {\n    prin`
- E0100: 2 programs. unexpected token
  - `return r\n}\n\nreadnum() Int io {\n  var n = 0\n  var c = input()\n  while c >= 48 and c <= 57 {\n    n = n * 10 + (c - 48)\n   `
  - ` return 0\n}\nreadnum() Int io{\n  var n = 0\n  var c = input()\n  while c>=48 and c<=57{\n    n = n*10+c-48\n    c = input()\n `

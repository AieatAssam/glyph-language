# Benchmark findings

Dev fitness: 38.2222

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.9425 |
| pass1 | 0.15 | 0.9 |
| pass3 | 0.15 | 0.95 |
| read | 0.8148 | 0.7544 |
| repair | 0.0 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 82.2411 (totals only)

## Most common diagnostics

- UNKNOWN: 71
- E0001: 63
- E0200: 26
- E0302: 21
- E0100: 6
- E0301: 2
- E0400: 1
- E0300: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 24 programs.
- E0001: 23 programs. invalid byte or character in source
  - `I can't write this program faithfully in Glyph as the spec defines it, so I'm not providing a code block.`
  - `I can't write this program in Glyph as specified, so I haven't produced a code block.\n\nGlyph has no text `
  - `I can't write this program faithfully in Glyph as specified, so I haven't produced a code block.\n\nGlyph h`
- E0302: 11 programs. no main function
- E0200: 6 programs. type mismatch
  - `put()\n  let n = len(s)\n  var i = 0\n  var start = true\n  while i < n {\n    if s[i] == 59 {\n      start = true\n    } else `
  - `put()\n  let n = len(a)\n  var i = 0\n  var keystart = 0\n  var inkey = true\n  while i < n {\n    if inkey {\n      if a[i] ==`
  - `r i=0\n  while i<len(a){\n    var j=i+1\n    while j<len(a){\n      if a[i]+a[j]==10{\n        n=n+1\n      }\n      j=j+1\n    `
- E0100: 2 programs. unexpected token
  - `readn() Int {\n  var c=input()\n  while c<48 or c>57 {\n    c=input()\n  }\n  var n=0\n  while c>=48 and c<=57 {`
  - `readnum()Int{\nvar c=input()\nwhile c<48 or c>57{\nc=input()\n}\nvar n=0\nwhile c>=48 and c<=57{\nn=n*10+(c-48)\nc=i`
- E0301: 1 programs. unknown name, or type or function used as value
  - `sum = 0\n  while not eof() {\n    sum = sum + input()\n  }\n  print sum\n}`

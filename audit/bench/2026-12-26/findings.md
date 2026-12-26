# Benchmark findings

Dev fitness: 38.3333

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.9655 |
| pass1 | 0.1444 | 0.9111 |
| pass3 | 0.15 | 0.9611 |
| read | 0.8333 | 0.737 |
| repair | 0.0 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 82.6545 (totals only)

## Most common diagnostics

- UNKNOWN: 82
- E0001: 69
- E0302: 28
- E0200: 18
- E0100: 7
- E0301: 2
- E0400: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 27 programs.
- E0001: 23 programs. invalid byte or character in source
  - `I can't write this program in Glyph as specified, so I haven't produced a code block.\n\nThe language has o`
  - `I can't write this program in Glyph as specified, so I'm not providing a code block.\n\nGlyph has no text o`
  - `I can't write this program in Glyph as the card defines it, so I haven't produced one.\n\nThe task needs th`
- E0302: 13 programs. no main function
- E0200: 4 programs. type mismatch
  - `r i=0\n  while i<len(a) {\n    var j=i+1\n    while j<len(a) {\n      if a[i]+a[j]==10 {\n        c=c+1\n      }\n      j=j+1\n `
  - `= 0\n  while i < len(s) {\n    if s[i] == 82 {\n      pos = pos + 1\n    }\n    if s[i] == 76 {\n      if pos > 0 {\n        po`
  - `input()\n  let n=len(a)\n  var best=0\n  var cur=0\n  var i=0\n  while i<n {\n    if i==0 {cur=1} else {if a[i]==a[i-1] {cur=c`
- E0100: 2 programs. unexpected token
  - `readnum()Int{\nvar n=0\nvar c=input()\nwhile c>=48 and c<=57{\nn=n*10+c-48\nc=input()\n}\nreturn n\n}\ndxOf(d Int)Int`
  - ` climb(5)==8\n\nmain [io]{\n  let n=input()\n  print climb(n)\n}`
- E0301: 1 programs. unknown name, or type or function used as value
  - `  while go {\n    if eof() {\n      go = false\n    } else {\n      s = s + input()\n    }\n  }\n  print s\n}`

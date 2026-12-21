# Benchmark findings

Dev fitness: 38.5

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.977 |
| pass1 | 0.15 | 0.9056 |
| pass3 | 0.15 | 0.9667 |
| read | 0.8333 | 0.7816 |
| repair | 0.0 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.3276 (totals only)

## Most common diagnostics

- UNKNOWN: 80
- E0001: 64
- E0302: 20
- E0200: 18
- E0100: 4
- E0400: 1
- E0300: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 32 programs.
- E0001: 27 programs. invalid byte or character in source
  - ````\nmain io {\n  var code = arr()\n  push(code, 1)\n  push(code, 5)\n  push(code, 3)\n  push(code, 0)\n  p`
  - `I can't write this program in Glyph as specified, so I won't provide a code block that would only look li`
  - `I can't write this program faithfully in Glyph as specified. The spec gives no way to read lines or words`
- E0302: 7 programs. no main function
- E0200: 2 programs. type mismatch
  - `put()\n  let n = len(w)\n  var bad = false\n  var i = 0\n  while i < n {\n    if w[i] >= 48 and w[i] <= 57 {\n      bad = true`
  - `put()\n  let n = len(a)\n  var best = 0\n  var run = 0\n  var i = 0\n  while i < n {\n    if i == 0 {\n      run = 1\n    } else`
- E0400: 1 programs. io effect in a function without io
  - ` while i<k{\n    s=s+input()\n    i=i+1\n  }\n  return s\n}\n\nmain io{\n  let rows=input()\n  var r=0\n  while r<rows{\n    let k=`

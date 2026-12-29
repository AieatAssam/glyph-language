# Benchmark findings

Dev fitness: 38.6206

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.954 |
| pass1 | 0.1111 | 0.9056 |
| pass3 | 0.15 | 0.95 |
| read | 0.8704 | 0.7895 |
| repair | 0.0488 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.049 (totals only)

## Most common diagnostics

- E0002: 170
- E0001: 146
- E0302: 17
- UNKNOWN: 11
- E0100: 2
- E0400: 1
- E0301: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- E0001: 65 programs. invalid byte or character in source
  - `I can't write this program from the spec as given, so I haven't produced a code block.\n\nThe task needs th`
  - `I can't write this in Glyph as the card defines it, so I'm not giving a program.\n\n- **No text values.** T`
  - `I can't write this in Glyph as specified, so I haven't produced a program. The spec doesn't support the t`
- E0002: 51 programs. non-canonical layout
  - `main io {\nvar s=0\nvar v=0\nvar d=false\nvar n=false\nvar c=input()\nwh c!=10{\nif c==45{\nn=true\n}else{\nif c>=48 `
  - `A\"}else{put\"C B\"}}}}\nhanoi(n Int,f Int,t Int,v Int)io{if n==0{ret}else{hanoi(n-1,f,v,t)mv(f,t)hanoi(n-1,v,t,f)}}\nmain io`
  - `fib(n Int) Int{var a=0 var b=1 var i=0 wh i<n{let t=(a+b)%1000000007 a=b b=t i=i+1} ret a}main io{let n=input(`
- E0302: 4 programs. no main function
- UNKNOWN: 2 programs.
- E0301: 1 programs. unknown name, or type or function used as value
  - `step(p Int,c Int)R{var q=p if c==82{q=p+1}else{if c==76{if p>0{q=p-1}else{}}else{}}ret q}main io{var p=0 var c=input(`

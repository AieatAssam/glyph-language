# Benchmark findings

Dev fitness: 37.7327

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.9655 |
| pass1 | 0.1 | 0.9222 |
| pass3 | 0.1389 | 0.9556 |
| read | 0.84 | 0.7238 |
| repair | 0.0496 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 82.735 (totals only)

## Most common diagnostics

- E0002: 181
- E0001: 129
- UNKNOWN: 18
- E0302: 15
- E0400: 2
- E0100: 2
- E0303: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- E0002: 56 programs. non-canonical layout
  - `=false var c=input() wh c!=10{if c>=48 and c<=57{n=n*10+c-48 d=true}else{if d{if neg{s=s-n}else{s=s+n}}n=0 d=false neg=c`
  - `ar n=0 var c=input() wh c!=-1{if c==105{n=n+1}else{if c==100{n=n-1}else{if c==114{n=0}}} wh c!=10 and c!=-1{c=input()} i`
  - `main io {\nvar c=0\nwh true{\nlet k=input()\nif k==1{c=c+1}else{if k==2{c=c-1}else{if k==3{c=0}else{}}}\nput c\n}`
- E0001: 50 programs. invalid byte or character in source
  - `I can't write this one faithfully in Glyph as the card defines it, so I won't produce a program that only`
  - `I can't write this program in Glyph as the spec stands, so I haven't written one.\n\nThe kernel card has no`
  - `I can't write this program. The Glyph spec doesn't support it:\n\n- **No string or byte type.** The only ty`
- UNKNOWN: 8 programs.
- E0302: 4 programs. no main function
- E0100: 2 programs. unexpected token
  - `b=c c=t i=i+1}ret a}}main io{let n=input()put ways(n)}`
  - `t=x%y x=y y=t}ret x}}main io{var a=0 var b=0 wh true{a=input()b=input()var g=gcd(a,b)put g put a/g*b}}`
- E0400: 1 programs. io effect in a function without io
  - `est(n Int)Int{var m=input()var i=1 wh i<n{let x=input()if x>m{m=x}else{}i=i+1}ret m}main io{let n=input()put best(n)}`

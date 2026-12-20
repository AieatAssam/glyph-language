# Benchmark findings

Dev fitness: 37.7865

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.9655 |
| pass1 | 0.1111 | 0.9222 |
| pass3 | 0.1444 | 0.95 |
| read | 0.8269 | 0.7339 |
| repair | 0.0403 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 82.8306 (totals only)

## Most common diagnostics

- E0002: 186
- E0001: 114
- UNKNOWN: 16
- E0302: 12
- E0303: 4
- E0100: 1
- E0301: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- E0001: 58 programs. invalid byte or character in source
  - `I can't write this faithfully in Glyph as specified, so I haven't provided a program. The kernel is missi`
  - `I can't write this program in Glyph as specified. The kernel has no text values to hold a line or a word,`
  - `I can't write this program in Glyph as the spec defines it, so I'm not providing one.\n\nThe kernel has onl`
- E0002: 56 programs. non-canonical layout
  - `h true{let k=input() if k==1{c=c+1}else{if k==2{c=c-1}else{c=0}} put c}}`
  - `mv(f Int,t Int) io {if f==1{if t==2{put \"A B\"}else{put \"A C\"}}else{if f==2{if t==1{put \"B A\"}else{put \"B C\"}}else{i`
  - `main io{\nlet a=2\nlet b=3\nput a+b\n}`
- E0302: 5 programs. no main function
- UNKNOWN: 4 programs.
- E0303: 1 programs. assignment to a let or parameter
  - `t{wh b!=0{var t=a%b a=b b=t}ret a}main io{wh true{var a=input()var b=input()var g=gcd(a,b)put g put a/g*b}}`

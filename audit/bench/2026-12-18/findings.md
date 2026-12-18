# Benchmark findings

Dev fitness: 36.8084

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.8571 | 0.977 |
| pass1 | 0.1111 | 0.9167 |
| pass3 | 0.1389 | 0.9611 |
| read | 0.86 | 0.8006 |
| repair | 0.041 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.8899 (totals only)

## Most common diagnostics

- E0002: 160
- E0001: 130
- UNKNOWN: 22
- E0302: 22
- E0100: 2
- E0400: 2
- E0301: 2
- E0303: 1
- E0003: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- E0001: 53 programs. invalid byte or character in source
  - `I can't write this program in Glyph as the spec currently stands, so I haven't produced a code block.\n\n- `
  - `I can't write this program in Glyph as the kernel card defines it, so I won't give you a code block that `
  - `I can't write a faithful program for this task in Glyph as specified, so I haven't produced a code block.`
- E0002: 51 programs. non-canonical layout
  - `main io {\nvar t=0\nvar v=input()\nwhile v!=0{\nt=t+v\nv=input()\n}\nprint t\n}`
  - `=false var c=input() while c!=10{if c>=48 and c<=57{cur=cur*10+c-48}else{if c==45{neg=true}else{if neg{sum=sum-cur}else{`
  - `}else{print\"C B\"}}}}\nhanoi(n Int,f Int,t Int,v Int)io{if n>0{hanoi(n-1,f,v,t)mv(f,t)hanoi(n-1,v,t,f)}else{}}\nmain io{let`
- UNKNOWN: 10 programs.
- E0302: 5 programs. no main function
- E0100: 1 programs. unexpected token
  - `}}i=i+1}print pairs}`
- E0003: 1 programs. keyword where an identifier is required
  - `000}else{r=0}}}}}}}}return r}main io{var total=0 var prev=0 var c=input()while c!=10{var d=value(c)total=total+d if prev`
- E0301: 1 programs. unknown name, or type or function used as value
  - `o{var s=0 while not eof(){s=s+input()}print s}`

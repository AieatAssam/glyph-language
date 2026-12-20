# Benchmark findings

Dev fitness: 37.7274

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.9885 |
| pass1 | 0.0944 | 0.9167 |
| pass3 | 0.15 | 0.9556 |
| read | 0.8148 | 0.8052 |
| repair | 0.0781 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 84.0191 (totals only)

## Most common diagnostics

- E0002: 180
- E0001: 59
- E0302: 41
- UNKNOWN: 34
- E0200: 22
- E0100: 2

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- E0002: 71 programs. non-canonical layout
  - `}else{print\"C B\"}}}}\nhanoi(n Int,f Int,t Int,v Int)io{if n>0{hanoi(n-1,f,v,t)emit(f,t)hanoi(n-1,v,t,f)}}\nmain io{let n=i`
  - `lse{print\"C B\"}}}}}}\nhanoi(n Int,f Int,t Int,v Int)io{if n==0{return}else{hanoi(n-1,f,v,t)move(f,t)hanoi(n-1,v,t,f)}}\nma`
  - `t)hanoi(n-1,s,t,f)}}\nmv(f Int,t Int)io{if f==0{if t==1{print\"A B\"}else{print\"A C\"}}else{if f==1{if t==0{print\"B A\"}else{`
- E0001: 26 programs. invalid byte or character in source
  - `I can't write this program in Glyph as specified, so I haven't written one.\n\nThe task needs three things `
  - `I can't write this program in Glyph as specified. The language has no way to hold or transform text:\n\n- T`
  - `I can't write this program in Glyph as specified, so I'm not giving a code block. Three parts of the spec`
- E0302: 16 programs. no main function
- UNKNOWN: 10 programs.
- E0200: 4 programs. type mismatch
  - `var i=0 while i<len(a){s=s+a[i]i=i+1}print s}`
  - ` a=input()let n=len(a)var count=0 var i=0 while i<n{var j=i+1 while j<n{if a[i]+a[j]==10{count=count+1}j=j+1}i=i+1}print`
  - ` s=input()let n=len(s)var total=0 var cur=0 var sign=1 var i=0 while i<n{let c=s[i]if c==43{total=total+sign*cur cur=0 s`
- E0100: 1 programs. unexpected token
  - `}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}}main io{let a=arr()var i=0 while i<26{push(a,0)i=i+1}var c=input()while c!=-1{if`

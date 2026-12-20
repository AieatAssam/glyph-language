# Benchmark findings

Dev fitness: 37.7804

| metric | dev | held-out |
|---|---|---|
| edit1 | 1.0 | 0.9655 |
| pass1 | 0.1222 | 0.9056 |
| pass3 | 0.1444 | 0.9611 |
| read | 0.8269 | 0.7746 |
| repair | 0.0177 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.0514 (totals only)

## Most common diagnostics

- E0002: 183
- E0001: 53
- E0302: 46
- E0200: 35
- UNKNOWN: 30
- E0100: 5
- E0400: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- E0002: 56 programs. non-canonical layout
  - `=false var c=input() while c!=10{if c>=48 and c<=57{num=num*10+(c-48) digits=true}else{if c==45{neg=true}else{if digits{`
  - `main io{\nvar c=0\nwhile true{\nvar k=input()\nif k==1{\nc=c+1\n}else{\nif k==2{\nc=c-1\n}else{\nif k==3{\nc=0\n}\n}\n}\npr`
  - `mv(s Int,t Int) io{if s==1{if t==2{print\"A B\"}else{print\"A C\"}}else{if s==2{if t==1{print\"B A\"}else{print\"B C\"}}els`
- E0001: 25 programs. invalid byte or character in source
  - `I can't write this program correctly from the spec you've given, so I haven't produced a code block.\n\nThe`
  - `I can't write this program in Glyph as specified, so I haven't given a code block.\n\nThe task needs two th`
  - `I can't write this program in Glyph as the spec defines it. The language has no text or character type: t`
- E0302: 17 programs. no main function
- E0200: 8 programs. type mismatch
  - `var i=0 while i<len(a){s=s+a[i]i=i+1}print s}`
  - ` s=input()let n=len(s)var counts=arr()var k=0 while k<=n{push(counts,0)k=k+1}var cur=0 var i=0 while i<n{let c=s[i]if(c>`
  - `r cur=0 while i<len(a){let c=a[i]if c>=48 and c<=57{cur=cur*10+c-48}else{if c==43{acc=acc+sign*cur sign=1 cur=0}else{if `
- UNKNOWN: 5 programs.
- E0100: 1 programs. unexpected token
  - `{c=input()}}readnum()Int io{var n=0 var c=input()while c!=10{n=n*10+c-48 c=input()}return n}main io{var q=arr()var h=0 w`
- E0400: 1 programs. io effect in a function without io
  - `}i=i+1 j=j-1}}if ok{print\"yes\"}else{print\"no\"}}main io{var go=true while go{var c=input()if c<0{go=false}else{var a=arr(`

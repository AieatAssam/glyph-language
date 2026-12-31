# Benchmark findings

Dev fitness: 48.3238

| metric | dev | held-out |
|---|---|---|
| edit1 | 0.8372 | 0.9655 |
| pass1 | 0.35 | 0.9111 |
| pass3 | 0.4556 | 0.95 |
| read | 0.939 | 0.8012 |
| repair | 0.0541 | 1.0 |
| token_efficiency | 0.5 | 0.5 |

Held-out fitness: 83.506 (totals only)

## Most common diagnostics

- UNKNOWN: 173
- E0302: 71
- E0001: 34
- E0202: 18
- E0100: 2
- E0303: 1
- E0300: 1

## What stopped first attempts

180 first attempts. Per code: programs it stopped, its meaning, and what the model wrote at the span (20 bytes before, 100 after).

- UNKNOWN: 62 programs.
- E0302: 27 programs. no main function
- E0001: 10 programs. invalid byte or character in source
  - `I can't write this program in Glyph as specified, so I'm not providing a code block.\n\nThe task needs two `
  - `I can't write this program in Glyph as specified, so I'm not providing a code block.\n\nThe problem is outp`
  - `I can't write a correct program for this task in Glyph as specified, so I'm not giving a code block.\n\nThe`
- E0202: 9 programs. example is false or traps
  - `eturn total + cur\n} example sumrow(\"1,2,3\") == 6\n\nmain io {\n  while more() {\n    let t = line()\n    print sumrow(t)\n  }\n`
  - ` }\n  return s+cur\n}\nexample rowsum(\"1,2,3\")==6\n\nmain io {\n  while more() {\n    let t=line()\n    print rowsum(t)\n  }\n}`
  - `{return at(s,i)-48} example dig(\"7\",0)==7\n\nmain io {\n  var s=line()\n  var y=dig(s,0)*1000+dig(s,1)*100+dig(s,2)*10+dig(s`
- E0100: 2 programs. unexpected token
  - `,63)\n  }\n}\n\nfn piece(s Text, i Int) Text {\n  if i >= len(s) { return \"\" }\n  var c = at(s, i)\n  if c >= 97 and c <= 122 {`
  - `err() io {\n  print \"error\"\n  let z=0\n  print 1/z\n}\n\nfill(s Text, a [Int]) io {\n  var i=0\n  var n=len(s)\n`
- E0300: 1 programs. duplicate or reserved name
  - `var v = 0\n      var more = true\n      while more {\n        if i < n {\n          var c = at(t, i)\n          if c >= 48 an`

// Tests for statements and blocks (RFC 0104 grammar: block, stmt, args; G1, G2, G7, G11; RFC 0113 W2). Each case
// lexes a source text and parses the whole program through parse(), with a stub expression parser
// in place of parser/expr.ts (subtask 9): an expression is one primary token. Offsets are bytes
// from 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { Kind } from '../lexer/token.ts';
import { parse } from './index.ts';
import type { ExprParser } from './decl.ts';

const PRIMARY = new Set<number>([Kind.INT, Kind.TEXT, Kind.IDENT, Kind.KW_TRUE, Kind.KW_FALSE]);

const stub: ExprParser = (tokens, at) => {
  const t = tokens[at];
  if (!PRIMARY.has(t.kind)) return { code: 'E0100', start: t.start, end: t.end };
  return { span: { start: t.start, end: t.end }, next: at + 1 };
};

const parseText = (text: string) => {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null);
  return parse(tokens, stub);
};

// Each accepted form is one declaration whose block ends at the closing brace of the text.
const accepts = (text: string) => {
  const r = parseText(text);
  assert.ok('tree' in r, text);
  assert.equal(r.tree.decls[0].body.end, text.length, text);
};

const e0100 = (start: number, end: number) => ({ error: { code: 'E0100', start, end } });

test('each assignment and binding form parses: let, var and IDENT = expr', () => {
  accepts('main io{let a=1}');
  accepts('main io{var a=1}');
  accepts('main io{a=1}');
  accepts('main io{let a=b var c=true a=c}');
});

test('a call statement parses with no arguments and with several (IDENT ( [args] ))', () => {
  accepts('main io{f()}');
  accepts('main io{f(1,b,"x")}');
});

test('print, if, if with else, and while each parse, with no separator between statements (G1)', () => {
  accepts('main io{print 1}');
  accepts('main io{print 1 print 2}');
  accepts('main io{f()print 1}');
  accepts('main io{if true{}}');
  accepts('main io{if true{print 1}else{print 2}}');
  accepts('main io{while false{}print 1}');
});

test('a bare return and a return with a value are the last item of a block (G2)', () => {
  accepts('main io{print 1 return}');
  accepts('main io{print 1 return 2}');
  accepts('main io{if true{return}return}');
});

test('return followed by a statement is E0100 at the statement (v6-err-ret-mid; G2)', () => {
  assert.deepEqual(parseText('main io{return print 1}'), e0100(15, 20));
});

test('return followed by an assignment is E0100 at the equals sign (G2)', () => {
  assert.deepEqual(parseText('main io{return x=1}'), e0100(16, 17));
});

test('else if is E0100 at the if: else takes a block (v6-err-else-if; G7)', () => {
  assert.deepEqual(parseText('main io{if true{}else if true{}}'), e0100(22, 24));
});

test('let with a type annotation is E0100 at the type (v6-err-let-type; G11)', () => {
  assert.deepEqual(parseText('main io{let a Int=1}'), e0100(14, 17));
});

test('a statement that starts with an integer is E0100 at the integer (no expression statements)', () => {
  assert.deepEqual(parseText('main io{1}'), e0100(8, 9));
});

test('a bare identifier with no = or ( after it is E0100 at the token after it', () => {
  assert.deepEqual(parseText('main io{x}'), e0100(9, 10));
});

test('example inside a block is E0100 at example, which is not a statement (G5)', () => {
  assert.deepEqual(parseText('main io{example 1}'), e0100(8, 15));
});

test('the old spelling wh is a name, so wh i<=3{} is E0100 at i (RFC 0113 W1, W2)', () => {
  assert.deepEqual(parseText('main io{wh i<=3{}}'), e0100(11, 12));
});

test('the old spelling put is a name, so put 1 is E0100 at the 1 (RFC 0113 W1)', () => {
  assert.deepEqual(parseText('main io{put 1}'), e0100(12, 13));
});

test('the old spelling ret is a name, so ret 1 as the last item is E0100 at the 1 (RFC 0113 W1)', () => {
  assert.deepEqual(parseText('main io{ret 1}'), e0100(12, 13));
});

test('a trailing comma in call arguments is E0100 at the closing parenthesis', () => {
  assert.deepEqual(parseText('main io{f(1,)}'), e0100(12, 13));
});

test('print with no expression is E0100 at the closing brace', () => {
  assert.deepEqual(parseText('main io{print}'), e0100(13, 14));
});

test('a let with no equals sign is E0100 at the token after the name', () => {
  assert.deepEqual(parseText('main io{let a 1}'), e0100(14, 15));
});

test('a block that is not closed is E0100 at EOF', () => {
  assert.deepEqual(parseText('main io{if true{}'), e0100(17, 17));
});

// The cases below use the real expression parser (parser/expr.ts), since print(1,2) and print-7 need
// its grouping and unary rules. parse() with no second argument uses it.
const parseReal = (text: string) => {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null);
  return parse(tokens);
};

const acceptsReal = (text: string) => {
  const r = parseReal(text);
  assert.ok('tree' in r, text);
  assert.equal(r.tree.decls[0].body.end, text.length, text);
};

test('two prints with no separator are two statements (G1, P1)', () => {
  acceptsReal('main io{print a print b}');
});

test('print-7 is print with a unary minus, not a binary minus with no left operand (P1)', () => {
  acceptsReal('main io{print-7}');
});

test('print 1 2 is E0100 at the second 2: print takes one expression (P1)', () => {
  assert.deepEqual(parseReal('main io{print 1 2}'), e0100(16, 17));
});

test('print(1,2) is E0100 at the comma: print takes one expression (P1)', () => {
  assert.deepEqual(parseReal('main io{print(1,2)}'), e0100(15, 16));
});

test('a statement that starts with an operator is E0100 at that operator (L2)', () => {
  assert.deepEqual(parseReal('main io{+1}'), e0100(8, 9));
  assert.deepEqual(parseReal('main io{-1}'), e0100(8, 9));
});

test('a statement that starts with ( or a text literal is E0100 at that token (L2)', () => {
  assert.deepEqual(parseReal('main io{(1)}'), e0100(8, 9));
  assert.deepEqual(parseReal('main io{"a"}'), e0100(8, 11));
});

test('return that is not last in its block is E0100 at the statement after it (G2)', () => {
  assert.deepEqual(parseReal('main io{return print 1}'), e0100(15, 20));
});

// RFC 0116 L3 matchst and arm (subtask 5). The scrutinee is read by the same path as an if condition.
test('a match statement parses with bare arms, binder arms, and a statement after it (L3 matchst, arm)', () => {
  accepts('main io{match a{A{}B{}}}');
  accepts('main io{match a{A(x){}B(x,y){print x}}}');
  accepts('main io{match a{A{}}print 1}');
});

test('an arm block may end with return (G2)', () => {
  accepts('main io{match a{A{return 1}}}');
});

test('the match tree keeps the arms in order, each tag, and each binder name', () => {
  const r = parseText('main io{match a{A(x,y){}B{}}}');
  assert.ok('tree' in r);
  const m = r.tree.decls[0].body.stmts[0];
  assert.equal(m.kind, 'match');
  assert.deepEqual(m.arms.map((arm) => [arm.tag.text, arm.binders.map((b) => b.text)]), [['A', ['x', 'y']], ['B', []]]);
});

test('the match node keeps the span of its closing brace, for the missing-arm check (M3)', () => {
  const r = parseText('main io{match a{A{}}}');
  assert.ok('tree' in r);
  assert.deepEqual(r.tree.decls[0].body.stmts[0].close, { start: 19, end: 20 });
});

test('an empty match is E0100 at its closing brace: one arm is needed (Decision 5)', () => {
  assert.deepEqual(parseText('main io{match a{}}'), e0100(16, 17));
});

test('a match with no { after the scrutinee is E0100 at the token there', () => {
  assert.deepEqual(parseText('main io{match a}'), e0100(15, 16));
});

test('an arm with no block is E0100 at the token after its tag', () => {
  assert.deepEqual(parseText('main io{match a{A}}'), e0100(17, 18));
});

test('an arm written A() is E0100 at the closing parenthesis: a binder is needed', () => {
  assert.deepEqual(parseText('main io{match a{A(){}}}'), e0100(18, 19));
});

test('a trailing comma in arm binders is E0100 at the closing parenthesis', () => {
  assert.deepEqual(parseText('main io{match a{A(x,){}}}'), e0100(20, 21));
});

test('a keyword where an arm tag is needed is E0003 at the keyword (G3)', () => {
  assert.deepEqual(parseText('main io{match a{let{}}}'), { error: { code: 'E0003', start: 16, end: 19 } });
});

test('a keyword as an arm binder is E0003 at the keyword (G3)', () => {
  assert.deepEqual(parseText('main io{match a{A(print){}}}'), { error: { code: 'E0003', start: 18, end: 23 } });
});

test('a match that is not closed is E0100 at EOF (G13)', () => {
  assert.deepEqual(parseText('main io{match a{A{}'), e0100(19, 19));
});

test('match is not an expression: print match is E0100 at match (G8, M6)', () => {
  assert.deepEqual(parseReal('main io{print match a{A{}}}'), e0100(14, 19));
});

test('a match whose scrutinee is a call parses with the real expression parser', () => {
  acceptsReal('main io{match f(1){A{}}}');
});

// RFC 0130 P1, P4, P5: print takes expr { "," expr }. Offsets are bytes from 0.
const printStarts = (text: string): number[] => {
  const r = parseReal(text);
  assert.ok('tree' in r, text);
  const stmt = r.tree.decls[0].body.stmts[0];
  if (stmt.kind !== 'print') assert.fail('print expected');
  return stmt.values.map((v) => v.start);
};

test('print takes a comma list of two items, each with its own start (RFC 0130 P1)', () => {
  // main io{print 1,2}: the items start at bytes 14 and 16.
  assert.deepEqual(printStarts('main io{print 1,2}'), [14, 16]);
});

test('print 1,2 print 3 is two statements with no separator (RFC 0130 P1)', () => {
  const r = parseReal('main io{print 1,2 print 3}');
  assert.ok('tree' in r);
  assert.deepEqual(r.tree.decls[0].body.stmts.map((s) => s.kind), ['print', 'print']);
});

test('print with a trailing comma is E0100 at the closing brace (RFC 0130 P4)', () => {
  // main io{print 1,}: the brace is at byte 16.
  assert.deepEqual(parseReal('main io{print 1,}'), e0100(16, 17));
});

test('print with a leading comma is E0100 at the token after the comma (RFC 0130 P4, Conflicts 2)', () => {
  // main io{print,1}: the token after the comma is 1 at byte 14.
  assert.deepEqual(parseReal('main io{print,1}'), e0100(14, 15));
});

test('print with two commas in a row is E0100 at the token after the second comma (RFC 0130 P4)', () => {
  // main io{print 1,,2}: the second 2 is at byte 17.
  assert.deepEqual(parseReal('main io{print 1,,2}'), e0100(17, 18));
});

test('print with a parenthesised comma is E0100 at the comma (RFC 0130 P5)', () => {
  // main io{print(1,2)}: the comma is at byte 15.
  assert.deepEqual(parseReal('main io{print(1,2)}'), e0100(15, 16));
});

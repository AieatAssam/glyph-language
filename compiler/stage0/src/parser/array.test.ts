// Tests for array types, index expressions and index assignments (RFC 0115 T1, A4, A5). Each case lexes
// a source text and parses the whole program with the real expression parser. Offsets are bytes from 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from './index.ts';

function parseText(text: string) {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null);
  return parse(tokens);
}

const e0100 = (start: number, end: number) => ({ error: { code: 'E0100', start, end } });

test('[Int] is a parameter type: an array type node with the text [Int] (T1)', () => {
  const r = parseText('f(a[Int])Int{return 0}');
  assert.ok('tree' in r);
  assert.deepEqual(r.tree.decls[0].params![0].type, { kind: 'array', text: '[Int]', start: 3, end: 8 });
});

test('[Int] is a result type, after the parameters (T1)', () => {
  const r = parseText('f(n Int)[Int]{return 0}');
  assert.ok('tree' in r);
  assert.deepEqual(r.tree.decls[0].result, { kind: 'array', text: '[Int]', start: 8, end: 13 });
});

test('a [ followed by anything but Int in a parameter type is E0100 at that token (T1, err-elem)', () => {
  assert.deepEqual(parseText('f(a[Bool])Int{return 0}'), e0100(4, 8));
});

test('a type [Int missing its ] is E0100 at the token where ] is needed', () => {
  assert.deepEqual(parseText('f(a[Int)Int{return 0}'), e0100(7, 8));
});

test('a [ followed by Bool in a result type is E0100 at Bool', () => {
  assert.deepEqual(parseText('f(n Int)[Bool]{}'), e0100(9, 13));
});

test('a[i] is an index expression whose array is the name and whose index is an expression (A4)', () => {
  const r = parseText('main io{print a[i+1]}');
  assert.ok('tree' in r);
  const stmt = r.tree.decls[0].body.stmts[0];
  if (stmt.kind !== 'print') assert.fail('print expected');
  const value = stmt.values[0];
  assert.equal(value.kind, 'index');
  assert.equal(value.array.text, 'a');
  assert.equal(value.index.kind, 'binary');
  assert.deepEqual(value.index.left, { kind: 'name', text: 'i', start: 16, end: 17 });
});

test('a[i]=x is an index assignment statement, not a name assignment (A5)', () => {
  const r = parseText('main io{a[0]=5}');
  assert.ok('tree' in r);
  const s = r.tree.decls[0].body.stmts[0];
  assert.equal(s.kind, 'index-assign');
  assert.equal(s.target.text, 'a');
  assert.equal(s.index.kind, 'int');
  assert.equal(s.value.kind, 'int');
});

test('an index expression can be a call argument and a return value (A4)', () => {
  const r = parseText('f(a[Int])Int{return a[0]}');
  assert.ok('tree' in r);
  assert.equal(r.tree.decls[0].body.stmts[0].kind, 'return');
});

test('a[i] on a name that is not a plain name, such as 1[0], is E0100 at the [ (A4, err-not-name)', () => {
  assert.deepEqual(parseText('main io{print 1[0]}'), e0100(15, 16));
});

test('a second index, a[1][0], is E0100 at the second [ (A4)', () => {
  assert.deepEqual(parseText('main io{print a[1][0]}'), e0100(18, 19));
});

test('a[i] with no = after it is a statement error at the token after the ]', () => {
  assert.deepEqual(parseText('main io{a[0]}'), e0100(12, 13));
});

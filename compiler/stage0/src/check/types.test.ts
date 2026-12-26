// Tests for the types and literals pass (RFC 0109 T1, T3, T6, P1). Each case parses a source text
// with the real parser and lists the errors that checkTypes gives for it, as code and span.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { checkTypes } from './types.ts';

type Found = { code: string; start: number; end: number };

// Every types error for a source text, in source order.
function errors(text: string): Found[] {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return checkTypes(parsed.tree).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('an Int literal at the largest value, or the smallest written as in T1, passes', () => {
  assert.deepEqual(errors('main io{print 9223372036854775807}'), []);
  assert.deepEqual(errors('main io{print-9223372036854775807-1}'), []);
});

test('an Int literal above the Int range is E0500 at the literal (T1), and no other error', () => {
  // main io{print 9223372036854775808}: the literal is at bytes 14 to 33.
  assert.deepEqual(errors('main io{print 9223372036854775808}'), [{ code: 'E0500', start: 14, end: 33 }]);
});

test('the range is checked before unary minus: print-9223372036854775808 is one E0500 at the literal', () => {
  // main io{print-9223372036854775808}: the literal is at bytes 14 to 33, after the minus at 13.
  assert.deepEqual(errors('main io{print-9223372036854775808}'), [{ code: 'E0500', start: 14, end: 33 }]);
});

test('a text literal as the whole argument of print passes (T3)', () => {
  assert.deepEqual(errors('main io{print"a"}'), []);
});

test('a text literal in a let is a Text value, so it passes (RFC 0122 X1, X2)', () => {
  assert.deepEqual(errors('main io{let t="x"}'), []);
});

test('a var of Text takes a Text value; an Int assigned to it is E0200 at the value (X2, B2)', () => {
  assert.deepEqual(errors('main io{var w="ab" w="cd"}'), []);
  // main io{var w="ab" w=1}: the value 1 is at bytes 21 to 22.
  assert.deepEqual(errors('main io{var w="ab" w=1}'), [{ code: 'E0200', start: 21, end: 22 }]);
});

test('a text literal returned from an Int function is E0200 at the literal (F4)', () => {
  // f Int{return"x"}: the literal is at bytes 12 to 15.
  assert.deepEqual(errors('f Int{return"x"}main io{}'), [{ code: 'E0200', start: 12, end: 15 }]);
});

test('a Text literal compared with an Int is E0200 at the == (RFC 0122 X3)', () => {
  // f Int{return 1}example 1=="a": the == is at bytes 24 to 26.
  assert.deepEqual(errors('f Int{return 1}example 1=="a"main io{}'), [{ code: 'E0200', start: 24, end: 26 }]);
});

test('print of a Bool is E0200 at the expression (P1)', () => {
  assert.deepEqual(errors('main io{print true}'), [{ code: 'E0200', start: 14, end: 18 }]);
});

test('print of a comparison is E0200 at the whole comparison (P1)', () => {
  assert.deepEqual(errors('main io{print 1<2}'), [{ code: 'E0200', start: 14, end: 17 }]);
});

test('print of Int arithmetic and of a unary minus passes', () => {
  assert.deepEqual(errors('main io{print 1+2*3 print-7}'), []);
});

test('Int as a value is E0301 at the name (T6)', () => {
  assert.deepEqual(errors('main io{print Int}'), [{ code: 'E0301', start: 14, end: 17 }]);
});

test('Bool as a value in a let is E0301 at the name (T6)', () => {
  assert.deepEqual(errors('main io{let a=Bool}'), [{ code: 'E0301', start: 14, end: 18 }]);
});

// RFC 0116 D4, V2, V3: declared types in signatures, bare tags, and tags used as statements.
test('a declared type as a parameter and as a result passes (RFC 0116 D4)', () => {
  assert.deepEqual(errors('type T{A}g(t T)T{return t}main io{}'), []);
});

test('a parameter or result type of Text passes (RFC 0122 X2, D4 as amended)', () => {
  assert.deepEqual(errors('f(t Text)io{}main io{}'), []);
  assert.deepEqual(errors('f Text{return"x"}main io{}'), []);
});

test('a parameter type that is not Int, Bool, Text or declared is E0301 at it (RFC 0116 D4)', () => {
  assert.deepEqual(errors('f(t Foo)io{}main io{}'), [{ code: 'E0301', start: 4, end: 7 }]);
});

test('a result type that is not Int, Bool, Text or declared is E0301 at it (RFC 0116 D4)', () => {
  assert.deepEqual(errors('f Foo{}main io{}'), [{ code: 'E0301', start: 2, end: 5 }]);
});

test('a Text field is E0100 in the parser (RFC 0116 D4, RFC 0122 X5)', () => {
  const { tokens } = lex(Buffer.from('type T{A(Text)}main io{}', 'utf8'));
  const r = parse(tokens);
  assert.equal('tree' in r, false);
  assert.equal('error' in r && r.error.code, 'E0100');
});

test('a bare tag is a value of its declared type, passed as an argument (RFC 0116 V2)', () => {
  assert.deepEqual(errors('type T{A|B}g(t T)T{return t}main io{let a=A g(B)}'), []);
});

test('a tag with fields used bare is E0200 at the tag (RFC 0116 V2)', () => {
  assert.deepEqual(errors('type T{A(Int)}main io{let a=A}'), [{ code: 'E0200', start: 28, end: 29 }]);
});

test('a tag used as a statement is E0200 at the tag (RFC 0116 V3)', () => {
  assert.deepEqual(errors('type T{A}main io{A()}'), [{ code: 'E0200', start: 17, end: 18 }]);
  assert.deepEqual(errors('type T{A(Int)}main io{A(1)}'), [{ code: 'E0200', start: 22, end: 23 }]);
});

test('a declared type name used as a value is E0301 at the name (T6)', () => {
  assert.deepEqual(errors('type T{A}main io{let a=T}'), [{ code: 'E0301', start: 23, end: 24 }]);
});

test('a tag returned from a function of another type is E0200 at the value (RFC 0116 F4)', () => {
  // type T{A}f Int{return A}: the value A is at bytes 22 to 23.
  assert.deepEqual(errors('type T{A}f Int{return A}main io{}'), [{ code: 'E0200', start: 22, end: 23 }]);
});

test('assigning a value of the same declared type passes, and of another type is E0200 at the value', () => {
  assert.deepEqual(errors('type T{A|B}main io{var t=A t=B}'), []);
  assert.deepEqual(errors('type T{A}type U{B}main io{var t=A t=B}'), [{ code: 'E0200', start: 36, end: 37 }]);
});

test('a let named as a tag is E0300 at the name (RFC 0116 D3)', () => {
  assert.deepEqual(errors('type T{A}main io{let A=1}'), [{ code: 'E0300', start: 21, end: 22 }]);
});

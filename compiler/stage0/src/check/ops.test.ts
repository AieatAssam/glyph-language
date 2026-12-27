// Tests for operators and conditions (RFC 0109 E3, E5, E8, E9). Each case parses a source text with
// the real parser and lists the errors that checkTypes gives for it, as code and span.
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

test('kc-bool-op: and with an Int operand is E0200 at the and (E3)', () => {
  assert.deepEqual(errors('main io{let a=1 and true}'), [{ code: 'E0200', start: 16, end: 19 }]);
});

test('kc-type: a condition that is Int is E0200 at the condition (E5)', () => {
  assert.deepEqual(errors('main io{if 1{}}'), [{ code: 'E0200', start: 11, end: 12 }]);
});

test('kc-text-cmp: == on Int and Bool is E0200 at the operator, with no second error (E3, E8)', () => {
  assert.deepEqual(errors('main io{if 1==true{}}'), [{ code: 'E0200', start: 12, end: 14 }]);
});

test('arithmetic with a Bool operand is E0200 at the operator, and print reports nothing more', () => {
  assert.deepEqual(errors('main io{print 1+true}'), [{ code: 'E0200', start: 15, end: 16 }]);
});

test('an order comparison of a Bool is E0200 at the operator', () => {
  assert.deepEqual(errors('main io{if true<1{}}'), [{ code: 'E0200', start: 15, end: 16 }]);
});

test('and and or take Bool only: an Int operand is E0200 at the keyword', () => {
  assert.deepEqual(errors('main io{print 1 and 2}'), [{ code: 'E0200', start: 16, end: 19 }]);
});

test('not takes Bool: not of an Int is E0200 at not', () => {
  assert.deepEqual(errors('main io{print not 1}'), [{ code: 'E0200', start: 14, end: 17 }]);
});

test('unary minus takes Int: minus of a Bool is E0200 at the minus', () => {
  assert.deepEqual(errors('main io{let a=-true}'), [{ code: 'E0200', start: 14, end: 15 }]);
});

test('a while condition that is Int is E0200 at the condition (E5)', () => {
  assert.deepEqual(errors('main io{while 1{}}'), [{ code: 'E0200', start: 14, end: 15 }]);
});

test('E8: a failed operator is ?, so an enclosing operator reports nothing more', () => {
  assert.deepEqual(errors('main io{if(1 and 2)==3{}}'), [{ code: 'E0200', start: 13, end: 16 }]);
});

test('E8: an unknown name is E0301 at the name, and its operator and condition add no error', () => {
  assert.deepEqual(errors('main io{if zz+1{}}'), [{ code: 'E0301', start: 11, end: 13 }]);
});

test('E9: the error of a nested operator is at that operator, not at the whole expression', () => {
  assert.deepEqual(errors('main io{if 1<2 and 3{}}'), [{ code: 'E0200', start: 15, end: 18 }]);
});

test('well-typed operators and conditions pass', () => {
  assert.deepEqual(errors('main io{if 1==2 and true!=false{}}'), []);
  assert.deepEqual(errors('main io{if 1<=2 or 3>1{print 1+2%5}}'), []);
  assert.deepEqual(errors('main io{while not false{}}'), []);
});

// RFC 0116 V4: no operator takes a declared value, and put of one is E0200 (P1).
test('== on two values of a declared type is E0200 at the operator (V4)', () => {
  assert.deepEqual(errors('type T{A|B}main io{if A==B{}}'), [{ code: 'E0200', start: 23, end: 25 }]);
});

test('arithmetic on a declared value is E0200 at the operator (V4)', () => {
  assert.deepEqual(errors('type T{A}main io{let a=A+1}'), [{ code: 'E0200', start: 24, end: 25 }]);
});

test('not of a declared value is E0200 at not (V4)', () => {
  assert.deepEqual(errors('type T{A}main io{let a=not A}'), [{ code: 'E0200', start: 23, end: 26 }]);
});

test('print of a declared value is E0200 at the argument (P1, V4)', () => {
  assert.deepEqual(errors('type T{A}main io{print A}'), [{ code: 'E0200', start: 23, end: 24 }]);
});

// RFC 0124 Y5: no operator takes a Byte operand. == and != are E0200 at the operator, as the other
// operators are, and each Byte operand is typed from its parameter.
test('RFC 0124 Y5: == on two Byte values is E0200 at the operator', () => {
  // f(b Byte){if b==b{}}: the == is at bytes 14 to 16.
  assert.deepEqual(errors('f(b Byte){if b==b{}}main io{}'), [{ code: 'E0200', start: 14, end: 16 }]);
});

test('RFC 0124 Y5: != on two Byte values is E0200 at the operator', () => {
  // f(b Byte){if b!=b{}}: the != is at bytes 14 to 16.
  assert.deepEqual(errors('f(b Byte){if b!=b{}}main io{}'), [{ code: 'E0200', start: 14, end: 16 }]);
});

test('RFC 0124 Y5: an order comparison of a Byte is E0200 at the operator', () => {
  // f(b Byte){if b<b{}}: the < is at bytes 14 to 15.
  assert.deepEqual(errors('f(b Byte){if b<b{}}main io{}'), [{ code: 'E0200', start: 14, end: 15 }]);
});

test('RFC 0124 Y5: arithmetic on a Byte is E0200 at the operator, and the return adds no error', () => {
  // f(b Byte)Int{return b+1}: the + is at bytes 21 to 22.
  assert.deepEqual(errors('f(b Byte)Int{return b+1}main io{}'), [{ code: 'E0200', start: 21, end: 22 }]);
});

test('RFC 0124 Y5: and on a Byte is E0200 at the keyword', () => {
  // f(b Byte){if b and b{}}: the and is at bytes 15 to 18.
  assert.deepEqual(errors('f(b Byte){if b and b{}}main io{}'), [{ code: 'E0200', start: 15, end: 18 }]);
});

test('RFC 0124 Y5: unary minus of a Byte is E0200 at the minus', () => {
  // f(b Byte){let a=-b}: the - is at bytes 16 to 17.
  assert.deepEqual(errors('f(b Byte){let a=-b}main io{}'), [{ code: 'E0200', start: 16, end: 17 }]);
});

// RFC 0124 Y6: put takes Int or Text, so a Byte is E0200 at the argument.
test('RFC 0124 Y6: print of a Byte is E0200 at the expression', () => {
  // f(b Byte){print b}: the b is at bytes 16 to 17.
  assert.deepEqual(errors('f(b Byte){print b}main io{}'), [{ code: 'E0200', start: 16, end: 17 }]);
});

// Tests for the array type, the array built-ins and their reserved names (RFC 0115 T1, T6, A1 to A3, A6,
// A7, M3 for print; subtask 5). Each case parses a source text and lists the types errors as code and span.
// The conformance rows are conformance/arrays/err-reserved, err-value, err-push-value and err-print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { checkTypes } from './types.ts';
import { checkProgram } from './program.ts';

type Found = { code: string; start: number; end: number };

function errors(text: string): Found[] {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return checkTypes(parsed.tree).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('a program that uses arrays as values, parameters and results passes', () => {
  assert.deepEqual(errors('main io{var a=arr()print len(a)}'), []);
  assert.deepEqual(errors('f(a[Int])Int{return len(a)}main io{print f(arr())}'), []);
  assert.deepEqual(errors('f(n Int)[Int]{return arr()}main io{print len(f(1))}'), []);
});

test('T1: a [Int] result is checked like any result: a value of another type is E0200 at the value', () => {
  // f(n Int)[Int]{return 1}main io{print 1}: the 1 at bytes 21 to 22.
  assert.deepEqual(errors('f(n Int)[Int]{return 1}main io{print 1}'), [{ code: 'E0200', start: 21, end: 22 }]);
});

test('T1: an argument that is not an array is E0200 at the argument', () => {
  // f(a[Int])Int{return 0}main io{print f(3)}: the 3 at bytes 38 to 39.
  assert.deepEqual(errors('f(a[Int])Int{return 0}main io{print f(3)}'), [{ code: 'E0200', start: 38, end: 39 }]);
});

test('A6: a let named len is E0300 at the name', () => {
  // main io{let len=1}: len at bytes 12 to 15.
  assert.deepEqual(errors('main io{let len=1}'), [{ code: 'E0300', start: 12, end: 15 }]);
});

test('A6: a function named push is E0300 at the name (program pass)', () => {
  // push(a Int)Int{return a}main io{print 1}: push at bytes 0 to 4.
  const { tokens } = lex(Buffer.from('push(a Int)Int{return a}main io{print 1}', 'utf8'));
  const parsed = parse(tokens);
  assert.ok('tree' in parsed);
  assert.deepEqual(checkProgram(parsed.tree, 40), { code: 'E0300', span: { start: 0, end: 4 } });
});

test('A6: a parameter named arr is E0300 at the name', () => {
  // f(arr Int)Int{return 1}main io{print f(1)}: arr at bytes 2 to 5.
  assert.deepEqual(errors('f(arr Int)Int{return 1}main io{print f(1)}'), [{ code: 'E0300', start: 2, end: 5 }]);
});

test('A6: arr used without a call is E0301 at the name', () => {
  // main io{print arr}: arr at bytes 14 to 17.
  assert.deepEqual(errors('main io{print arr}'), [{ code: 'E0301', start: 14, end: 17 }]);
});

test('A3: push is a statement only, so push(a,1) as a value is E0200 at the call', () => {
  // main io{var a=arr()print push(a,1)}: push(a,1) at bytes 25 to 34.
  assert.deepEqual(errors('main io{var a=arr()print push(a,1)}'), [{ code: 'E0200', start: 25, end: 34 }]);
});

test('A7: print of an array is E0200 at the argument (P1, M3)', () => {
  // main io{print arr()}: arr() at bytes 14 to 19.
  assert.deepEqual(errors('main io{print arr()}'), [{ code: 'E0200', start: 14, end: 19 }]);
});

test('A7: a wrong argument count is E0200 at the callee name', () => {
  // main io{var a=arr()push(a)}: push at bytes 19 to 23.
  assert.deepEqual(errors('main io{var a=arr()push(a)}'), [{ code: 'E0200', start: 19, end: 23 }]);
});

test('A7: a wrong argument type is E0200 at the argument', () => {
  // main io{var a=arr()push(a,true)}: true at bytes 26 to 30.
  assert.deepEqual(errors('main io{var a=arr()push(a,true)}'), [{ code: 'E0200', start: 26, end: 30 }]);
});

test('A7: len of a non-array is E0200 at the argument', () => {
  // main io{print len(1)}: 1 at bytes 18 to 19.
  assert.deepEqual(errors('main io{print len(1)}'), [{ code: 'E0200', start: 18, end: 19 }]);
});

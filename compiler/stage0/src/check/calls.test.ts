// Tests for calls and returns (RFC 0109 E6, T5, F4, F6; subtask 9). Each case parses a source text
// with the real parser and lists the errors that checkTypes gives for it, as code and span. The
// conformance rows (kc-arity, kc-void-value, kc-ret-value, kc-ret-bare, kc-fn-value) are the files
// under conformance/kernel/.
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

test('E6: a call with the right number and types of arguments passes', () => {
  assert.deepEqual(errors('add(a Int,b Int)Int{return a+b}main io{print add(1,2)}'), []);
  assert.deepEqual(errors('pick(b Bool)Int{if b{return 1}return 2}main io{print pick(true)}'), []);
});

test('kc-arity: too few arguments is E0200 at the callee name (E6)', () => {
  // add(a Int,b Int)Int{return a+b}main io{print add(1)}: the callee add is at bytes 45 to 48.
  assert.deepEqual(errors('add(a Int,b Int)Int{return a+b}main io{print add(1)}'), [{ code: 'E0200', start: 45, end: 48 }]);
});

test('E6: too many arguments is E0200 at the callee name, not at the extra argument', () => {
  assert.deepEqual(errors('f(a Int)io{}main io{f(1,2)}'), [{ code: 'E0200', start: 20, end: 21 }]);
});

test('E6: an argument of the wrong type is E0200 at the argument', () => {
  assert.deepEqual(errors('f(a Int)io{}main io{f(true)}'), [{ code: 'E0200', start: 22, end: 26 }]);
});

test('kc-void-value: a call of a function with no result used as a value is E0200 at the call (T5)', () => {
  assert.deepEqual(errors('f{}main io{let x=f()}'), [{ code: 'E0200', start: 17, end: 20 }]);
});

test('T5: a call of a function with no result as a statement is fine', () => {
  assert.deepEqual(errors('f{}main io{f()}'), []);
});

test('a call of a function with a result as a statement is fine, and its value is dropped', () => {
  assert.deepEqual(errors('f Int{return 1}main io{f()}'), []);
});

test('an unknown callee is E0301 at the name (E8: the call takes ?, with no more error)', () => {
  assert.deepEqual(errors('main io{zz()}'), [{ code: 'E0301', start: 8, end: 10 }]);
});

test('kc-ret-value: a value returned from a function with no result is E0200 at the value (F4)', () => {
  // f io{return 1}: the value 1 is at bytes 12 to 13.
  assert.deepEqual(errors('f io{return 1}main io{f()}'), [{ code: 'E0200', start: 12, end: 13 }]);
});

test('kc-ret-bare: a bare return in a function with a result is E0200 at return (F4)', () => {
  // f Int io{return}: return is at bytes 9 to 15.
  assert.deepEqual(errors('f Int io{return}main io{print f()}'), [{ code: 'E0200', start: 9, end: 15 }]);
});

test('F4: a return value of the wrong type is E0200 at the value', () => {
  // f Int{return true}: the value true is at bytes 13 to 17.
  assert.deepEqual(errors('f Int{return true}main io{print f()}'), [{ code: 'E0200', start: 13, end: 17 }]);
});

test('F4: a bare return in a function with no result is fine, and so is return in a nested if', () => {
  assert.deepEqual(errors('g(n Int)io{if n==0{return}print n}main io{g(0)}'), []);
});

test('kc-fn-value: a function name used as a value is E0301 at the name (F6)', () => {
  // add(a Int,b Int)Int{return a+b}main io{let f=add}: the name add is at bytes 45 to 48.
  assert.deepEqual(errors('add(a Int,b Int)Int{return a+b}main io{let f=add}'), [{ code: 'E0301', start: 45, end: 48 }]);
});

// RFC 0116 V1, V2: a tag built with fields follows E6. A count error is E0200 at the tag.
test('a tag built with fields of the right types passes (RFC 0116 V1)', () => {
  assert.deepEqual(errors('type T{A(Int)}main io{let a=A(1)}'), []);
  assert.deepEqual(errors('type T{A(Int,Bool)}main io{let a=A(1,true)}'), []);
});

test('a tag built with too few arguments is E0200 at the tag (RFC 0116 V1)', () => {
  assert.deepEqual(errors('type T{A(Int,Bool)}main io{let a=A(1)}'), [{ code: 'E0200', start: 33, end: 34 }]);
});

test('a tag built with an argument of the wrong type is E0200 at the argument (RFC 0116 V1)', () => {
  assert.deepEqual(errors('type T{A(Int)}main io{let a=A(true)}'), [{ code: 'E0200', start: 30, end: 34 }]);
});

test('a bare tag written A() is E0200 at the tag (RFC 0116 V2)', () => {
  assert.deepEqual(errors('type T{A}main io{let a=A()}'), [{ code: 'E0200', start: 23, end: 24 }]);
});

test('a bare tag given arguments is E0200 at the tag (RFC 0116 V1)', () => {
  assert.deepEqual(errors('type T{A}main io{let a=A(1)}'), [{ code: 'E0200', start: 23, end: 24 }]);
});

// RFC 0124 Y2, E6: a Byte parameter takes only a Byte argument; an Int argument is E0200 (exact match).
test('RFC 0124 E6: a Byte argument to a Byte parameter passes', () => {
  // g(n Byte){}f(b Byte){g(b)}: no error.
  assert.deepEqual(errors('g(n Byte){}f(b Byte){g(b)}main io{}'), []);
});

test('RFC 0124 E6: a literal Int argument to a Byte parameter is E0200 at the argument', () => {
  // g(n Byte){}main io{g(1)}: the 1 is at bytes 21 to 22.
  assert.deepEqual(errors('g(n Byte){}main io{g(1)}'), [{ code: 'E0200', start: 21, end: 22 }]);
});

test('RFC 0124 E6: an Int argument to a Byte parameter is E0200 at the argument', () => {
  // g(n Int){}f(b Byte){g(b)}: the b in the call is at bytes 22 to 23.
  assert.deepEqual(errors('g(n Int){}f(b Byte){g(b)}main io{}'), [{ code: 'E0200', start: 22, end: 23 }]);
});

// RFC 0124 Y4: byte takes one Int and returns Byte; int takes one Byte and returns Int. Argument types are exact (E6).
test('RFC 0124 Y4: byte of an Int and int of a Byte pass, and a Byte result is a Byte value', () => {
  assert.deepEqual(errors('main io{let b=byte(1)}'), []);
  assert.deepEqual(errors('main io{print int(byte(65))}'), []);
  assert.deepEqual(errors('f(b Byte)Byte{return b}main io{let c=f(byte(7))}'), []);
});

test('RFC 0124 Y4: int of an Int literal is E0200 at the argument (E6, exact match)', () => {
  // main io{print int(1)}: the 1 is at bytes 18 to 19.
  assert.deepEqual(errors('main io{print int(1)}'), [{ code: 'E0200', start: 18, end: 19 }]);
});

test('RFC 0124 Y4: byte of a Byte is E0200 at the argument (E6, exact match)', () => {
  // f(b Byte){let c=byte(b)}: the b in the call is at bytes 21 to 22.
  assert.deepEqual(errors('f(b Byte){let c=byte(b)}main io{}'), [{ code: 'E0200', start: 21, end: 22 }]);
});

test('RFC 0124 Y4: a call to byte as a Int result is E0200 at the call (F4)', () => {
  // f Int{return byte(1)}main io{}: the call is at bytes 13 to 20.
  assert.deepEqual(errors('f Int{return byte(1)}main io{}'), [{ code: 'E0200', start: 13, end: 20 }]);
});

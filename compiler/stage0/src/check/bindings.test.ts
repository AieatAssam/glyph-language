// Tests for the bindings (RFC 0109 B1 to B5). Each case parses a source text with the real parser and
// lists the errors that checkTypes gives for it, as code and span. The conformance rows (kc-unknown,
// kc-use-before, kc-assign-let, kc-assign-param, kc-assign-type, kc-dup-param, kc-dup-param-2,
// kc-reserved-int, kc-reserved-byte) are the files under conformance/kernel/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { checkTypes } from './types.ts';

type Found = { code: string; start: number; end: number };

// Every types-and-bindings error for a source text, in source order.
function errors(text: string): Found[] {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return checkTypes(parsed.tree).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('B1: a let takes the type of its value, so print of a Bool name is E0200 at the name', () => {
  assert.deepEqual(errors('main io{let b=true print b}'), [{ code: 'E0200', start: 25, end: 26 }]);
});

test('B2: a var may be assigned a value of its own type, and then used', () => {
  assert.deepEqual(errors('main io{var a=1 a=a+1 print a}'), []);
});

test('B3: an inner block may shadow an outer name, and the outer one is seen again after it', () => {
  assert.deepEqual(errors('main io{let a=1 if true{let a=2 print a}print a}'), []);
});

test('B3: a binding is not visible after its block ends, so the later use is E0301', () => {
  assert.deepEqual(errors('main io{if true{let a=1}print a}'), [{ code: 'E0301', start: 30, end: 31 }]);
});

test('B2: a var assigned in an inner block is the same variable', () => {
  assert.deepEqual(errors('main io{var a=1 if true{a=2}print a}'), []);
});

test('B2: assigning to an unknown name is E0301 at the target', () => {
  assert.deepEqual(errors('main io{zz=1}'), [{ code: 'E0301', start: 8, end: 10 }]);
});

test('B2: a parameter is immutable, so assigning to it is E0303 at the name', () => {
  assert.deepEqual(errors('f(n Int)io{n=2}main io{f(1)}'), [{ code: 'E0303', start: 11, end: 12 }]);
});

test('B4: a let of a parameter name in the body is E0300 at the new name', () => {
  assert.deepEqual(errors('f(a Int)Int{let a=1 return a}main io{print f(1)}'), [{ code: 'E0300', start: 16, end: 17 }]);
});

test('B4: a second let of the same name in one block is E0300 at the second name', () => {
  assert.deepEqual(errors('main io{let a=1 let a=2}'), [{ code: 'E0300', start: 20, end: 21 }]);
});

test('B5: a binding may not take a function name, so let f is E0300 at f', () => {
  assert.deepEqual(errors('f{}main io{let f=1}'), [{ code: 'E0300', start: 15, end: 16 }]);
});

test('X6: Text may not be a let, var, parameter or match binder name, so each is E0300 at Text', () => {
  assert.deepEqual(errors('main io{let Text=1 print 1}'), [{ code: 'E0300', start: 12, end: 16 }]);
  assert.deepEqual(errors('main io{var Text=1 print 1}'), [{ code: 'E0300', start: 12, end: 16 }]);
  assert.deepEqual(errors('f(Text Int)Int{return 1}main io{print f(1)}'), [{ code: 'E0300', start: 2, end: 6 }]);
  assert.deepEqual(errors('type T{A(Int)}main io{match A(1){A(Text){}}}'), [{ code: 'E0300', start: 35, end: 39 }]);
});

test('B5: an inner block may not reuse a reserved name either', () => {
  assert.deepEqual(errors('main io{if true{let byte=1}}'), [{ code: 'E0300', start: 20, end: 24 }]);
});

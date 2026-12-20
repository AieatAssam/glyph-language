// Tests for the return analysis (RFC 0109 F3; subtask 10). Each case parses a source text with the real
// parser and lists the E0201 errors that checkReturns gives for it, as code and span. The conformance
// rows (kc-missing-ret, kc-if-else-partial, kc-wh-return) are the files under conformance/kernel/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { checkReturns } from './returns.ts';

type Found = { code: string; start: number; end: number };

// Every E0201 for a source text, in source order.
function errors(text: string): Found[] {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return checkReturns(parsed.tree).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('F3: a result function whose last item is return returns, so it has no error', () => {
  assert.deepEqual(errors('f(n Int)Int{return n}main io{print f(1)}'), []);
});

test('F3: an if with an else whose two blocks both return is a return', () => {
  assert.deepEqual(errors('f(n Int)Int{if n==0{return 1}else{return 2}}main io{print f(0)}'), []);
});

test('F3: nested ifs with else on every level return on every path', () => {
  assert.deepEqual(errors('f(n Int)Int{if n==0{if n==1{return 1}else{return 2}}else{return 3}}main io{print f(0)}'), []);
});

test('kc-missing-ret: an if with no else does not return, so E0201 at the closing brace of f (F3)', () => {
  assert.deepEqual(errors('f(n Int)Int{if n==0{return 1}}main io{print f(0)}'), [{ code: 'E0201', start: 29, end: 30 }]);
});

test('kc-if-else-partial: an else block that does not return leaves the if not returning (F3)', () => {
  assert.deepEqual(errors('f(n Int)Int io{if n==0{return 1}else{print 2}}main io{print f(0)}'), [
    { code: 'E0201', start: 45, end: 46 },
  ]);
});

test('kc-wh-return: a while never returns, so E0201 at the closing brace of f (F3)', () => {
  assert.deepEqual(errors('f Int{while false{return 1}}main io{print f()}'), [{ code: 'E0201', start: 27, end: 28 }]);
});

test('F3: a result function with an empty body does not return, so E0201 at its brace', () => {
  assert.deepEqual(errors('f Int{}main io{}'), [{ code: 'E0201', start: 6, end: 7 }]);
});

test('F3: a function with no result clause is never checked here', () => {
  assert.deepEqual(errors('f{print 1}main io{}'), []);
});

// The offset of the first occurrence of a substring, so an expected span names its token by text.
function at(text: string, needle: string): number {
  const i = text.indexOf(needle);
  assert.ok(i >= 0, needle);
  return i;
}

test('M7: a match whose every arm returns is a return, so no E0201 (RFC 0116 M7)', () => {
  assert.deepEqual(errors('type T{A|B}f(t T)Int{match t{A{return 1}B{return 2}}}main io{print f(A)}'), []);
});

test('M7: a match with one arm that does not return is E0201 at the closing brace of f (RFC 0116 M7)', () => {
  const text = 'type T{A|B}f(t T)Int io{match t{A{return 1}B{print 2}}}main io{print f(A)}';
  assert.deepEqual(errors(text), [{ code: 'E0201', start: at(text, 'main') - 1, end: at(text, 'main') }]);
});

test('M7: a match that is not the last item does not make the block return (RFC 0116 M7)', () => {
  const text = 'type T{A|B}f(t T)Int{match t{A{return 1}B{return 2}}print 3}main io{print f(A)}';
  assert.deepEqual(errors(text), [{ code: 'E0201', start: at(text, 'main') - 1, end: at(text, 'main') }]);
});

test('M7: an arm that ends in an if with else, both returning, counts as returning (RFC 0116 M7, F3)', () => {
  assert.deepEqual(
    errors('type T{A|B}f(t T)Int{match t{A{if true{return 1}else{return 2}}B{return 3}}}main io{print f(A)}'),
    [],
  );
});

test('M7: nested matches return when every innermost arm returns (RFC 0116 M7)', () => {
  assert.deepEqual(
    errors('type T{A|B}type U{C|D}f(t T,u U)Int{match t{A{match u{C{return 1}D{return 2}}}B{return 3}}}main io{print f(A,C)}'),
    [],
  );
});

test('F3: a return that is not the last item is a parse error, so it is not seen here', () => {
  const { tokens } = lex(Buffer.from('f(n Int)Int{return 1 print 2}main io{}', 'utf8'));
  assert.ok('error' in parse(tokens));
});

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

test('F3: a result function whose last item is ret returns, so it has no error', () => {
  assert.deepEqual(errors('f(n Int)Int{ret n}main io{put f(1)}'), []);
});

test('F3: an if with an else whose two blocks both return is a return', () => {
  assert.deepEqual(errors('f(n Int)Int{if n==0{ret 1}else{ret 2}}main io{put f(0)}'), []);
});

test('F3: nested ifs with else on every level return on every path', () => {
  assert.deepEqual(errors('f(n Int)Int{if n==0{if n==1{ret 1}else{ret 2}}else{ret 3}}main io{put f(0)}'), []);
});

test('kc-missing-ret: an if with no else does not return, so E0201 at the closing brace of f (F3)', () => {
  assert.deepEqual(errors('f(n Int)Int{if n==0{ret 1}}main io{put f(0)}'), [{ code: 'E0201', start: 26, end: 27 }]);
});

test('kc-if-else-partial: an else block that does not return leaves the if not returning (F3)', () => {
  assert.deepEqual(errors('f(n Int)Int io{if n==0{ret 1}else{put 2}}main io{put f(0)}'), [
    { code: 'E0201', start: 40, end: 41 },
  ]);
});

test('kc-wh-return: a wh never returns, so E0201 at the closing brace of f (F3)', () => {
  assert.deepEqual(errors('f Int{wh false{ret 1}}main io{put f()}'), [{ code: 'E0201', start: 21, end: 22 }]);
});

test('F3: a result function with an empty body does not return, so E0201 at its brace', () => {
  assert.deepEqual(errors('f Int{}main io{}'), [{ code: 'E0201', start: 6, end: 7 }]);
});

test('F3: a function with no result clause is never checked here', () => {
  assert.deepEqual(errors('f{put 1}main io{}'), []);
});

test('F3: a ret that is not the last item is a parse error, so it is not seen here', () => {
  const { tokens } = lex(Buffer.from('f(n Int)Int{ret 1 put 2}main io{}', 'utf8'));
  assert.ok('error' in parse(tokens));
});

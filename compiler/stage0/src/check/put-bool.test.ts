// Tests for the type of a single print item that is a Bool (RFC 0126 P1). A Bool is E0200 at the
// expression; the if form that prints a Bool through Int items passes. The conformance rows are
// conformance/kernel/put-bool-e0200 and conformance/kernel/put-bool-if.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { checkTypes } from './types.ts';

type Found = { code: string; start: number; end: number };

function errors(text: string): Found[] {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return checkTypes(parsed.tree).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('print of a comparison is E0200 at the comparison, bytes 14 to 17 (RFC 0126 P1)', () => {
  // main io{print 1<2}: the item 1<2 is at bytes 14 to 17.
  assert.deepEqual(errors('main io{print 1<2}'), [{ code: 'E0200', start: 14, end: 17 }]);
});

test('the if form that prints Int items instead of a Bool passes (RFC 0126 P1)', () => {
  assert.deepEqual(errors('main io{if 1<2{print 1}else{print 0}}'), []);
});

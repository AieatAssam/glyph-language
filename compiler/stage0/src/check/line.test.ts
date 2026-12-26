// Tests for the reserved name line (RFC 0127 L1; Conflicts 7). Only the reserved-name part of subtask 5 is
// here. The built-in line() itself waits on RFC 0122's Text type (check/types.ts has no Text yet), so the
// call rules (E0200, E0301 at a bare use, E0400) are not tested here. Each source goes through checkRecord,
// the same path as `glyphc check`. Byte spans count from the start of the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRecord } from '../check.ts';

// The code and span of the one record a source gives, or null when the source passes.
function recordOf(src: string): { code: string; span: { start: number; end: number } } | null {
  const line = checkRecord(Buffer.from(src));
  return line === null ? null : JSON.parse(line);
}

test('line-err-reserved: a let named line is E0300 at the name (L1)', () => {
  // main io{let line=1}: line at bytes 12 to 16.
  assert.deepEqual(recordOf('main io{let line=1}'), { code: 'E0300', span: { start: 12, end: 16 } });
});

test('line-err-reserved: a var named line is E0300 at the name (L1)', () => {
  assert.deepEqual(recordOf('main io{var line=1}'), { code: 'E0300', span: { start: 12, end: 16 } });
});

test('line-err-reserved: a parameter named line is E0300 at the name (L1)', () => {
  // f(line Int)Int{return 1}: line at bytes 2 to 6.
  assert.deepEqual(recordOf('f(line Int)Int{return 1}main io{print f(1)}'), { code: 'E0300', span: { start: 2, end: 6 } });
});

test('line-err-reserved: a function named line is E0300 at the name (L1)', () => {
  // line Int{return 1}main io{print 1}: line at bytes 0 to 4.
  assert.deepEqual(recordOf('line Int{return 1}main io{print 1}'), { code: 'E0300', span: { start: 0, end: 4 } });
});

test('line-ok: a name that starts with line is an ordinary name (L1)', () => {
  assert.equal(recordOf('main io{let lines=1 print lines}'), null);
});

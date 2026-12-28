// Tests for the built-in line() and its reserved name (RFC 0127 L1, L2; Conflicts 7). The built-in is in
// calls.ts, its io effect in effects.ts and examples.ts. Each source goes through checkRecord, the same path
// as `glyphc check`. Byte spans count from the start of the source, end exclusive.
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

test('line-err-args: line with an argument is E0200 at the callee name (L1)', () => {
  // main io{print line(1)}: line at bytes 14 to 18.
  assert.deepEqual(recordOf('main io{print line(1)}'), { code: 'E0200', span: { start: 14, end: 18 } });
});

test('line-err-bare: line used without () is E0301 at the name (L1)', () => {
  // main io{print line}: line at bytes 14 to 18.
  assert.deepEqual(recordOf('main io{print line}'), { code: 'E0301', span: { start: 14, end: 18 } });
});

test('line-err-io: line() in a function without io is E0400 at line (L2)', () => {
  // f Int{var s=line()return 0}main io{print f()}: line at bytes 12 to 16.
  assert.deepEqual(recordOf('f Int{var s=line()return 0}main io{print f()}'), { code: 'E0400', span: { start: 12, end: 16 } });
});

test('line-err-example: line() in an example is E0400 at line (L2)', () => {
  // f Int{return 1}example line()=="a" main io{print f()}: line at bytes 23 to 27.
  assert.deepEqual(recordOf('f Int{return 1}example line()=="a" main io{print f()}'), { code: 'E0400', span: { start: 23, end: 27 } });
});

test('line-ok: line() in an io function, bound to a let, passes (L1, L2)', () => {
  assert.equal(recordOf('main io{let x=line()print x}'), null);
});

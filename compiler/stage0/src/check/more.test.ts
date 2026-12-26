// Tests for the built-in more() (RFC 0129 M1, M2, M8; subtask 3). Each source goes through checkRecord,
// the same path as `glyphc check`, and the test reads the one record. The conformance rows (more-err-*)
// are the files under conformance/kernel/. Byte spans count from the start of the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRecord } from '../check.ts';

// The code and span of the one record a source gives, or null when the source passes.
function recordOf(src: string): { code: string; span: { start: number; end: number } } | null {
  const line = checkRecord(Buffer.from(src));
  return line === null ? null : JSON.parse(line);
}

test('more: a call in a function with io passes and is Bool (M1, M2)', () => {
  assert.equal(recordOf('main io{if more(){print 1}else{print 0}}'), null);
});

test('more-err-no-io: more() in a function without io is E0400 at more (M2)', () => {
  // f Bool{return more()}main io{if f(){print 1}}: more at bytes 14 to 18.
  assert.deepEqual(recordOf('f Bool{return more()}main io{if f(){print 1}}'), { code: 'E0400', span: { start: 14, end: 18 } });
});

test('more-err-example: more() in an example is E0400 at more (M2, EX2)', () => {
  // f Bool{return true}example more()main io{print 1}: more at bytes 27 to 31.
  assert.deepEqual(recordOf('f Bool{return true}example more()main io{print 1}'), { code: 'E0400', span: { start: 27, end: 31 } });
});

test('more-err-reserved: a let named more is E0300 at the name (M1)', () => {
  assert.deepEqual(recordOf('main io{let more=1}'), { code: 'E0300', span: { start: 12, end: 16 } });
  assert.deepEqual(recordOf('main io{var more=1}'), { code: 'E0300', span: { start: 12, end: 16 } });
});

test('more-err-reserved: a parameter named more is E0300 at the name (M1)', () => {
  // f(more Int)Int{return 1}: more at bytes 2 to 6.
  assert.deepEqual(recordOf('f(more Int)Int{return 1}main io{print f(1)}'), { code: 'E0300', span: { start: 2, end: 6 } });
});

test('more-err-reserved: a function named more is E0300 at the name (M1)', () => {
  assert.deepEqual(recordOf('more Int{return 1}main io{print 1}'), { code: 'E0300', span: { start: 0, end: 4 } });
});

test('more-err-value: more without () is E0301 at the name (M1)', () => {
  assert.deepEqual(recordOf('main io{print more}'), { code: 'E0301', span: { start: 14, end: 18 } });
});

test('more with arguments is E0200 at the callee name (M1, as for input)', () => {
  // main io{print more(1)}: more at bytes 14 to 18.
  assert.deepEqual(recordOf('main io{print more(1)}'), { code: 'E0200', span: { start: 14, end: 18 } });
});

test('more is Bool: print of more() is E0200 at the call, as for any Bool in print', () => {
  // main io{print more()}: the call at bytes 14 to 20.
  assert.deepEqual(recordOf('main io{print more()}'), { code: 'E0200', span: { start: 14, end: 20 } });
});

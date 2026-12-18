// Tests for the built-in input() (RFC 0114 I1, I2; subtask 5). Each source goes through checkRecord, the
// same path as `glyphc check`, and the test reads the one record. The conformance rows (input-err-*) are
// the files under conformance/kernel/. Byte spans count from the start of the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRecord } from '../check.ts';

// The code and span of the one record a source gives, or null when the source passes.
function recordOf(src: string): { code: string; span: { start: number; end: number } } | null {
  const line = checkRecord(Buffer.from(src));
  return line === null ? null : JSON.parse(line);
}

test('input-err-no-io: input() in a function without io is E0400 at input (I2)', () => {
  // f Int{return input()}main io{print f()}: input at bytes 13 to 18.
  assert.deepEqual(recordOf('f Int{return input()}main io{print f()}'), { code: 'E0400', span: { start: 13, end: 18 } });
});

test('input-err-value: input without () is E0301 at the name (I1)', () => {
  assert.deepEqual(recordOf('main io{print input}'), { code: 'E0301', span: { start: 14, end: 19 } });
});

test('input-err-reserved: a let named input is E0300 at the name (B5 as amended)', () => {
  assert.deepEqual(recordOf('main io{let input=1}'), { code: 'E0300', span: { start: 12, end: 17 } });
  assert.deepEqual(recordOf('main io{var input=1}'), { code: 'E0300', span: { start: 12, end: 17 } });
});

test('input-err-reserved: a parameter named input is E0300 at the name (B5 as amended)', () => {
  // f(input Int)Int{return 1}: input at bytes 2 to 7.
  assert.deepEqual(recordOf('f(input Int)Int{return 1}main io{print f(1)}'), { code: 'E0300', span: { start: 2, end: 7 } });
});

test('input-err-fn: a function named input is E0300 at the name (B5 as amended)', () => {
  assert.deepEqual(recordOf('input Int{return 1}main io{print 1}'), { code: 'E0300', span: { start: 0, end: 5 } });
});

test('input-err-example: input() in an example is E0400 at input (EX2)', () => {
  // f Int{return 1}example input()==1 main io{print f()}: input at bytes 23 to 28.
  assert.deepEqual(recordOf('f Int{return 1}example input()==1 main io{print f()}'), {
    code: 'E0400',
    span: { start: 23, end: 28 },
  });
});

test('input with arguments is E0200 at the callee name (E6 applied to the built-in)', () => {
  // main io{print input(1)}: input at bytes 14 to 19.
  assert.deepEqual(recordOf('main io{print input(1)}'), { code: 'E0200', span: { start: 14, end: 19 } });
});

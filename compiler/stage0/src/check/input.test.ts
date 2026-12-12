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
  // f Int{ret input()}main io{put f()}: input at bytes 10 to 15.
  assert.deepEqual(recordOf('f Int{ret input()}main io{put f()}'), { code: 'E0400', span: { start: 10, end: 15 } });
});

test('input-err-value: input without () is E0301 at the name (I1)', () => {
  assert.deepEqual(recordOf('main io{put input}'), { code: 'E0301', span: { start: 12, end: 17 } });
});

test('input-err-reserved: a let named input is E0300 at the name (B5 as amended)', () => {
  assert.deepEqual(recordOf('main io{let input=1}'), { code: 'E0300', span: { start: 12, end: 17 } });
  assert.deepEqual(recordOf('main io{var input=1}'), { code: 'E0300', span: { start: 12, end: 17 } });
});

test('input-err-reserved: a parameter named input is E0300 at the name (B5 as amended)', () => {
  // f(input Int)Int{ret 1}: input at bytes 2 to 7.
  assert.deepEqual(recordOf('f(input Int)Int{ret 1}main io{put f(1)}'), { code: 'E0300', span: { start: 2, end: 7 } });
});

test('input-err-fn: a function named input is E0300 at the name (B5 as amended)', () => {
  assert.deepEqual(recordOf('input Int{ret 1}main io{put 1}'), { code: 'E0300', span: { start: 0, end: 5 } });
});

test('input-err-example: input() in an example is E0400 at input (EX2)', () => {
  // f Int{ret 1}ex input()==1 main io{put f()}: input at bytes 15 to 20.
  assert.deepEqual(recordOf('f Int{ret 1}ex input()==1 main io{put f()}'), {
    code: 'E0400',
    span: { start: 15, end: 20 },
  });
});

test('input with arguments is E0200 at the callee name (E6 applied to the built-in)', () => {
  // main io{put input(1)}: input at bytes 12 to 17.
  assert.deepEqual(recordOf('main io{put input(1)}'), { code: 'E0200', span: { start: 12, end: 17 } });
});

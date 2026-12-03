// Tests for the examples pass (RFC 0109 EX2, C0; subtask 12). Each source goes through checkRecord, so
// the test also covers the order of the passes (C0). The conformance rows kc-example-type and
// kc-effect-example are the files under conformance/kernel/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { checkRecord } from '../check.ts';

// The code and span of the one record checkRecord gives for src, or null when src passes.
function recordOf(src: string): { code: string; span: { start: number; end: number } } | null {
  const line = checkRecord(Buffer.from(src, 'utf8'));
  if (line === null) return null;
  const { code, span } = JSON.parse(line) as { code: string; span: { start: number; end: number } };
  return { code, span };
}

test('kc-example-type: an example that is not Bool is E0200 at the example (EX2)', () => {
  // f Int{ret 1}ex 1: the example 1 is at bytes 15 to 16.
  assert.deepEqual(recordOf('f Int{ret 1}ex 1 main io{put f()}'), { code: 'E0200', span: { start: 15, end: 16 } });
});

test('an example that is Bool, and calls no io function, passes', () => {
  assert.equal(recordOf('f{}ex 1==1 main io{}'), null);
  assert.equal(recordOf('double(x Int)Int{ret x*2}ex double(3)==6 main io{}'), null);
});

test('kc-effect-example: an example that calls an io function is E0400 at the callee (EX2)', () => {
  // say Int io{ret 1}ex say()==1: the callee say is at bytes 20 to 23.
  assert.deepEqual(
    recordOf('say Int io{ret 1}ex say()==1 main io{put say()}'),
    { code: 'E0400', span: { start: 20, end: 23 } },
  );
});

test('C0: examples are checked only when no other error is reported', () => {
  // The example 1 would be E0200 at byte 15, but the if condition is E0200 at byte 28, and only that
  // error is reported.
  assert.deepEqual(recordOf('f Int{ret 1}ex 1 main io{if 1{}}'), { code: 'E0200', span: { start: 28, end: 29 } });
});

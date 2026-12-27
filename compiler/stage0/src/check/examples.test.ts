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
  // f Int{return 1}example 1: the example 1 is at bytes 23 to 24.
  assert.deepEqual(recordOf('f Int{return 1}example 1 main io{print f()}'), { code: 'E0200', span: { start: 23, end: 24 } });
});

test('an example that is Bool, and calls no io function, passes', () => {
  assert.equal(recordOf('f{}example 1==1 main io{}'), null);
  assert.equal(recordOf('double(x Int)Int{return x*2}example double(3)==6 main io{}'), null);
});

test('kc-effect-example: an example that calls an io function is E0400 at the callee (EX2)', () => {
  // say Int io{return 1}example say()==1: the callee say is at bytes 28 to 31.
  assert.deepEqual(
    recordOf('say Int io{return 1}example say()==1 main io{print say()}'),
    { code: 'E0400', span: { start: 28, end: 31 } },
  );
});

test('an unbound name in an example is E0301 at the name (the types pass errors are not dropped)', () => {
  // f{}example nope==1: the name nope is at bytes 11 to 15.
  assert.deepEqual(recordOf('f{}example nope==1 main io{}'), { code: 'E0301', span: { start: 11, end: 15 } });
});

test('a call with the wrong arity in an example is E0200 at the callee name', () => {
  // double(x Int)Int{return x*2}example double(1,2)==2: the callee double is at bytes 36 to 42.
  assert.deepEqual(
    recordOf('double(x Int)Int{return x*2}example double(1,2)==2 main io{}'),
    { code: 'E0200', span: { start: 36, end: 42 } },
  );
});

test('an integer literal above the Int range in an example is E0500 at the literal', () => {
  // f{}example 9223372036854775808==1: the literal is at bytes 11 to 30.
  assert.deepEqual(recordOf('f{}example 9223372036854775808==1 main io{}'), { code: 'E0500', span: { start: 11, end: 30 } });
});

test('C0: examples are checked only when no other error is reported', () => {
  // The example 1 would be E0200 at byte 23, but the if condition is E0200 at byte 36, and only that
  // error is reported.
  assert.deepEqual(recordOf('f Int{return 1}example 1 main io{if 1{}}'), { code: 'E0200', span: { start: 36, end: 37 } });
});

// RFC 0124 Y9, EX2: byte and int have no io mark, so an example may call them. This is the program of
// conformance/bytes/example.test.
test('RFC 0124 Y9: an example may call byte and int, which are not io (EX2)', () => {
  assert.equal(recordOf('f(n Int)Int{return int(byte(n))}example f(65)==65 main io{print f(65)}'), null);
});

// RFC 0124 Y9, EX3: an example that traps is E0202 at the example, whatever traps it. Here a division by
// zero traps; the example keyword is at byte 23, so the record starts there.
test('RFC 0124 Y9: an example that traps is E0202 at the example (EX3)', () => {
  const r = recordOf('f(n Int)Int{return 1/n}example f(0)==1 main io{print f(1)}');
  assert.equal(r?.code, 'E0202');
  assert.equal(r?.span.start, 23);
});

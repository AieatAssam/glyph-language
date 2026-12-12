// Tests for the examples run at check (RFC 0109 EX3; subtask 19). checkRecord runs each example through
// the codegen that build and run use. A false or trapping example is an E0202 record with its span, and a
// program whose examples hold gives no record. The conformance rows are the files under conformance/kernel/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { checkRecord } from './check.ts';
import { compile } from './compile.ts';

function recordOf(text: string): unknown {
  const line = checkRecord(Buffer.from(text, 'utf8'));
  return line === null ? null : JSON.parse(line.trim());
}

test('kc-example: a false example is E0202 from ex to the end of its expression (EX3)', () => {
  assert.deepEqual(recordOf('f Int{ret 1}ex 1==2 main io{put f()}'), { code: 'E0202', span: { start: 12, end: 19 } });
});

test('kc-example-trap: an example that divides by zero is E0202 (EX3, TR1)', () => {
  assert.deepEqual(recordOf('f Int{ret 1}ex 1/0==0 main io{put f()}'), { code: 'E0202', span: { start: 12, end: 21 } });
});

test('kc-example-budget: an example that exhausts the step budget is E0202 (EX3, TR3)', () => {
  assert.deepEqual(recordOf('spin Int{wh true{}ret 0}ex spin()==0 main io{}'), { code: 'E0202', span: { start: 24, end: 36 } });
});

test('kc-example-stack: an example that exhausts the call depth is E0202 (EX3, TR2)', () => {
  assert.deepEqual(recordOf('f(n Int)Bool{ret f(n)}ex f(1)main io{}'), { code: 'E0202', span: { start: 22, end: 29 } });
});

test('example-ok: examples that hold give no record (EX3)', () => {
  assert.equal(recordOf('double(x Int)Int{ret x*2}ex double(3)==6 ex not false main io{put double(4)}'), null);
});

test('sample: the Summary program gives no record, since its example holds (EX3)', () => {
  assert.equal(recordOf('sq(n Int)Int{ret n*n}ex sq(3)==9 main io{var i=1 wh i<=3{put sq(i)i=i+1}}'), null);
});

test('compile reports the E0202 code and span of a false example', () => {
  const r = compile(Buffer.from('f Int{ret 1}ex 1==2 main io{put f()}', 'utf8'));
  assert.ok('reason' in r);
  assert.equal(r.code, 'E0202');
  assert.deepEqual(r.span, { start: 12, end: 19 });
});

test('a program with no example that fails gives no E0202 record from the example run', () => {
  assert.equal(recordOf('main io{put 1}'), null);
});

// RFC 0114 subtask 8: an example never reaches codegen with input(), so no example module imports fd_read.
// The checker refuses input() in an example (EX2, I2) before compile runs, so the example run never sees it.
test('an example that calls input is E0400 at input, before any example module is built (EX2, I2)', () => {
  // f Int{ret 1}ex input()==1 main io{put f()}: input at bytes 15 to 20.
  assert.deepEqual(recordOf('f Int{ret 1}ex input()==1 main io{put f()}'), { code: 'E0400', span: { start: 15, end: 20 } });
});

// A program that calls input in main still runs its examples. Its module imports fd_read, so the example
// run must supply fd_read too, or the instance fails to link and the false example goes unreported.
test('a false example in a program that calls input in main is E0202 (RFC 0114 subtask 6, EX3)', () => {
  // f Int{ret 0}ex f()==1: the span runs from ex (byte 12) to the end of the expression (byte 21).
  assert.deepEqual(recordOf('f Int{ret 0}ex f()==1 main io{put input()}'), { code: 'E0202', span: { start: 12, end: 21 } });
});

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

test('kc-example: a false example is E0202 from example to the end of its expression (EX3)', () => {
  // f Int{return 1}example 1==2: example at bytes 15 to 21, its expression ends at byte 27.
  assert.deepEqual(recordOf('f Int{return 1}example 1==2 main io{print f()}'), { code: 'E0202', span: { start: 15, end: 27 } });
});

test('kc-example-trap: an example that divides by zero is E0202 (EX3, TR1)', () => {
  assert.deepEqual(recordOf('f Int{return 1}example 1/0==0 main io{print f()}'), { code: 'E0202', span: { start: 15, end: 29 } });
});

test('kc-example-budget: an example that exhausts the step budget is E0202 (EX3, TR3)', () => {
  assert.deepEqual(recordOf('spin Int{while true{}return 0}example spin()==0 main io{}'), { code: 'E0202', span: { start: 30, end: 47 } });
});

test('kc-example-stack: an example that exhausts the call depth is E0202 (EX3, TR2)', () => {
  assert.deepEqual(recordOf('f(n Int)Bool{return f(n)}example f(1)main io{}'), { code: 'E0202', span: { start: 25, end: 37 } });
});

test('example-ok: examples that hold give no record (EX3)', () => {
  assert.equal(recordOf('double(x Int)Int{return x*2}example double(3)==6 example not false main io{print double(4)}'), null);
});

test('sample: the Summary program gives no record, since its example holds (EX3)', () => {
  assert.equal(recordOf('sq(n Int)Int{return n*n}example sq(3)==9 main io{var i=1 while i<=3{print sq(i)i=i+1}}'), null);
});

test('compile reports the E0202 code and span of a false example', () => {
  const r = compile(Buffer.from('f Int{return 1}example 1==2 main io{print f()}', 'utf8'));
  assert.ok('reason' in r);
  assert.equal(r.code, 'E0202');
  assert.deepEqual(r.span, { start: 15, end: 27 });
});

test('a program with no example that fails gives no E0202 record from the example run', () => {
  assert.equal(recordOf('main io{print 1}'), null);
});

// RFC 0114 subtask 8: an example never reaches codegen with input(), so no example module imports fd_read.
// The checker refuses input() in an example (EX2, I2) before compile runs, so the example run never sees it.
test('an example that calls input is E0400 at input, before any example module is built (EX2, I2)', () => {
  // f Int{return 1}example input()==1 main io{print f()}: input at bytes 23 to 28.
  assert.deepEqual(recordOf('f Int{return 1}example input()==1 main io{print f()}'), { code: 'E0400', span: { start: 23, end: 28 } });
});

// A program that calls input in main still runs its examples. Its module imports fd_read, so the example
// run must supply fd_read too, or the instance fails to link and the false example goes unreported.
test('a false example in a program that calls input in main is E0202 (RFC 0114 subtask 6, EX3)', () => {
  // f Int{return 0}example f()==1: the span runs from example (byte 15) to the end of the expression (byte 29).
  assert.deepEqual(recordOf('f Int{return 0}example f()==1 main io{print input()}'), { code: 'E0202', span: { start: 15, end: 29 } });
});

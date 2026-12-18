// Tests for the loop step budget in generateProgram (RFC 0109 TR3): each call frame has its own counter,
// one while condition evaluation adds 1, and the evaluation that would make the count exceed 10000000 traps
// step-exhausted. Each program runs in Node's engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { compile } from './compile.ts';
import { run } from '../../../toolkit/run.ts';

async function result(text: string) {
  const r = compile(Buffer.from(text, 'utf8'));
  if ('reason' in r) assert.fail(`expected a module for ${text}: ${r.reason}`);
  return run(r.wasm, { engine: 'node' });
}

test('digit-sum: a while loop over the digits of 1204 prints 7 (RFC 0109 test plan)', async () => {
  const res = await result('main io{var n=1204 var s=0 while 0<n{s=s+n%10 n=n/10}print s}');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '7\n');
});

test('step budget: 10000000 condition evaluations in one frame pass (TR3)', async () => {
  // 9999999 true tests plus one false test is 10000000 evaluations.
  const res = await result('main io{var i=0 while i<9999999{i=i+1}print i}');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '9999999\n');
});

test('step budget: the 10000001st condition evaluation in one frame traps step-exhausted (TR3)', async () => {
  // 10000000 true tests plus one false test is 10000001 evaluations, so the last one traps.
  const res = await result('main io{var i=0 while i<10000000{i=i+1}print i}');
  assert.equal(res.exitCode, 1);
  assert.equal(res.stdout, '');
  assert.equal(res.stderr, 'trap: step-exhausted\n');
});

test('step budget is per call frame: two calls of 6000000 evaluations each pass (TR3)', async () => {
  const res = await result('f io{var i=0 while i<5999999{i=i+1}}main io{f()f()print 1}');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '1\n');
});

test('a trap after output keeps the output written before it (TR1)', async () => {
  const res = await result('main io{print 1 while true{}}');
  assert.equal(res.exitCode, 1);
  assert.equal(res.stdout, '1\n');
  assert.equal(res.stderr, 'trap: step-exhausted\n');
});

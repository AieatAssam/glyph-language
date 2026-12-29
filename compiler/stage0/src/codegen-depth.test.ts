// Tests for the call-depth limit in generateProgram (RFC 0109 TR2): main is at depth 1, each call adds one
// level while its body runs, and a call that would make the depth 10001 traps stack-exhausted. Each
// program runs in Node's engine.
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

test('trap-stack: unbounded recursion traps stack-exhausted (RFC 0109 TR2)', async () => {
  const res = await result('f(n Int)Int{return f(n)}main io{print f(1)}');
  assert.equal(res.exitCode, 1);
  assert.equal(res.stdout, '');
  assert.equal(res.stderr, 'trap: stack-exhausted\n');
});

test('a chain reaching depth 10000 passes: main, then f(9999) down to f(1) (TR2)', async () => {
  const res = await result('f(n Int)Int{if n<=1{return 1}return f(n-1)+1}main io{print f(9999)}');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '9999\n');
});

test('one call deeper traps: f(10000) makes depth 10001 (TR2)', async () => {
  const res = await result('f(n Int)Int{if n<=1{return 1}return f(n-1)+1}main io{print f(10000)}');
  assert.equal(res.exitCode, 1);
  assert.equal(res.stdout, '');
  assert.equal(res.stderr, 'trap: stack-exhausted\n');
});

test('depth is restored when a call returns: 20000 sequential calls pass (TR2)', async () => {
  const res = await result('g io{}main io{var i=0 while i<20000{g()i=i+1}print i}');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '20000\n');
});

test('a bare return leaves the depth as it was: 10000 early returns pass (TR2)', async () => {
  const res = await result('g(n Int)io{if n==0{return}print n}main io{var i=0 while i<10000{g(0)i=i+1}print 7}');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '7\n');
});

test('a return with a value leaves the depth as it was: 20000 calls that return early pass (TR2)', async () => {
  const res = await result('f(n Int)Int{if n==0{return 0}return f(n-1)}main io{var i=0 while i<20000{i=i+f(3)+1}print i}');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '20000\n');
});

// Tests for functions in generateProgram (RFC 0109 F1, F5, E6, TR1): Int and Bool parameters, results, calls
// as statements and values, io and no-io functions, and recursion. Each program runs in Node's engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { compile } from './compile.ts';
import { run } from '../../../toolkit/run.ts';

async function output(text: string): Promise<string> {
  const r = compile(Buffer.from(text, 'utf8'));
  if ('reason' in r) assert.fail(`expected a module for ${text}: ${r.reason}`);
  const res = await run(r.wasm, { engine: 'node' });
  assert.equal(res.trap, null);
  assert.equal(res.exitCode, 0);
  return res.stdout;
}

test('fn-call: two Int parameters, an Int result (RFC 0109 F1)', async () => {
  assert.equal(await output('add(a Int,b Int)Int{return a+b}main io{print add(2,3)}'), '5\n');
});

test('fn-result-io: a function with io and a result runs its print, then returns (RFC 0109 F1)', async () => {
  assert.equal(await output('sq(x Int)Int io{print x return x*x}main io{print sq(3)}'), '3\n9\n');
});

test('fn-bool-param: a Bool parameter takes a Bool argument and tests as a condition (RFC 0109 T2, E6)', async () => {
  assert.equal(await output('pick(b Bool)Int{if b{return 1}return 2}main io{print pick(true)print pick(false)}'), '1\n2\n');
});

test('a Bool parameter is a Bool value: it returns, and it takes a comparison as its argument', async () => {
  assert.equal(await output('same(b Bool)Bool{return b}main io{if same(1<2){print 1}if same(false){print 9}}'), '1\n');
});

test('a Bool name is not an Int value: print of a Bool parameter is refused', () => {
  const r = compile(Buffer.from('f(b Bool)Int{print b return 1}main io{print f(true)}', 'utf8'));
  assert.ok('reason' in r);
  assert.match(r.reason, /Bool name is not an Int value/);
});

test('a Bool argument to an Int parameter is refused by the count or the type of the call', () => {
  const r = compile(Buffer.from('f(n Int)Int{return n}main io{print f(1<2)}', 'utf8'));
  assert.ok('reason' in r);
});

test('fn-io: a function with io and no result is called as a statement (RFC 0109 F1)', async () => {
  assert.equal(await output('say(x Int)io{print x}main io{say(4)}'), '4\n');
});

test('fn-void: a declaration with no parameters and no result, called as a statement (RFC 0109 F1)', async () => {
  assert.equal(await output('f{}main io{f()}'), '');
});

test('fn-recursion: a function calls itself (RFC 0109 F5)', async () => {
  assert.equal(await output('fact(n Int)Int{if n<=1{return 1}return n*fact(n-1)}main io{print fact(10)}'), '3628800\n');
});

test('a call may name a declaration that comes later in the file', async () => {
  assert.equal(await output('main io{print g(2)}g(n Int)Int{return n+1}'), '3\n');
});

test('trap-pure: a trap inside a function with no mark still traps overflow (RFC 0109 F7, TR1)', async () => {
  const r = compile(Buffer.from('f(n Int)Int{return 4611686018427387904*n}main io{print f(2)}', 'utf8'));
  if ('reason' in r) assert.fail(r.reason);
  const res = await run(r.wasm, { engine: 'node' });
  assert.equal(res.exitCode, 1);
  assert.equal(res.stderr, 'trap: overflow\n');
});

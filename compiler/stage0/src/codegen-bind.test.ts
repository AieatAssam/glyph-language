// Tests for bindings and conditionals in generateProgram (RFC 0109 B1, B3, B4, F3, C1, C2): scopes and
// shadowing, and the return rule of an if with both arms returning. Each program runs in Node's engine.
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

test('let and var: an assigned var is read back (RFC 0109 B1, B2)', async () => {
  assert.equal(await output('main io{let a=1 var b=2 b=b+a print b}'), '3\n');
});

test('shadow: an inner let hides the outer name only inside its block (RFC 0109 B3, B5)', async () => {
  assert.equal(await output('main io{let a=1 if true{let a=2 print a}print a}'), '2\n1\n');
});

test('an assignment to an outer var after a shadowing block reaches the outer var', async () => {
  assert.equal(await output('main io{var a=1 if true{let a=2 print a}a=3 print a}'), '2\n3\n');
});

test('a let inside a while body is a new binding on each pass', async () => {
  assert.equal(await output('main io{var i=0 while i<2{let k=i print k i=i+1}}'), '0\n1\n');
});

test('if-else-return: both arms return, so the function needs no return after the if (RFC 0109 F3)', async () => {
  assert.equal(await output('f(n Int)Int{if n==0{return 1}else{return 2}}main io{print f(0)print f(1)}'), '1\n2\n');
});

test('nested if-else whose arms all return satisfy F3 for the outer if', async () => {
  const src = 'f(n Int)Int{if n==0{return 1}else{if n==1{return 2}else{return 3}}}main io{print f(0)print f(1)print f(2)}';
  assert.equal(await output(src), '1\n2\n3\n');
});

test('return-bare: a bare return leaves an io function from inside an if (RFC 0109 C2)', async () => {
  assert.equal(await output('g(n Int)io{if n==0{return}print n}main io{g(0)g(1)}'), '1\n');
});

test('a result function whose if has no else does not return on every path (RFC 0109 F3)', () => {
  const r = compile(Buffer.from('f(n Int)Int{if n==0{return 1}}main io{print f(0)}', 'utf8'));
  assert.ok('reason' in r);
  assert.match(r.reason, /must end with ret/);
});

// Tests for Text values in code generation (RFC 0122 X1, X2, X4, X7; Decisions 1 and 3): a literal pushes its
// offset and length, a Text value is copied as two slots by let, var, assignment, argument passing and return,
// and put of a Text value writes its bytes and then LF through print_text. Each program runs in Node's engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { compile } from './compile.ts';
import { run } from '../../../toolkit/run.ts';

async function output(text: string): Promise<string> {
  const r = compile(Buffer.from(text, 'utf8'));
  if ('reason' in r) assert.fail(`expected a module for ${text}: ${r.reason}`);
  assert.equal(WebAssembly.validate(r.wasm), true, `the module for ${text} must validate`);
  const res = await run(r.wasm, { engine: 'node' });
  assert.equal(res.trap, null);
  assert.equal(res.exitCode, 0);
  return res.stdout;
}

test('a literal pushes two values, and put of it writes the bytes then LF (X1, X4, Decision 1, 3)', async () => {
  assert.equal(await output('main io{print"ab"}'), 'ab\n');
});

test('put of an empty literal writes only LF: the length is 0 (X1)', async () => {
  assert.equal(await output('main io{print""}'), '\n');
});

test('put of a parenthesized literal writes its bytes (X4)', async () => {
  assert.equal(await output('main io{print("a")}'), 'a\n');
});

test('a let of Text copies its two slots, and a var copy reads the same bytes (X2)', async () => {
  assert.equal(await output('main io{let w="ab"var v=w print v print w}'), 'ab\nab\n');
});

test('an assignment to a var of Text replaces both slots (X2)', async () => {
  assert.equal(await output('main io{var v="ab"v="cd"print v}'), 'cd\n');
});

test('a Text parameter receives the argument, and a Text result is returned in two slots (X2)', async () => {
  assert.equal(await output('f(t Text)Text{return t}g(s Text)io{print s}main io{g(f("hi"))}'), 'hi\n');
});

test('a result of Text that is a call is printed directly (X2, X4)', async () => {
  assert.equal(await output('s Text{return"x"}main io{print s()}'), 'x\n');
});

test('a Text value dropped as a call statement drops both of its slots (X2)', async () => {
  assert.equal(await output('s Text{return"x"}main io{s()print 1}'), '1\n');
});

test('a literal used twice is placed in the static data once (Decision 1)', () => {
  const r = compile(Buffer.from('main io{print"zqxj"print"zqxj"}', 'utf8'));
  if ('reason' in r) assert.fail(r.reason);
  const bytes = Buffer.from(r.wasm);
  assert.notEqual(bytes.indexOf('zqxj'), -1);
  assert.equal(bytes.indexOf('zqxj'), bytes.lastIndexOf('zqxj'));
});

test('a module with a Text parameter and result validates even when it is never called (X2)', () => {
  const r = compile(Buffer.from('f(t Text)Text{return t}main io{}', 'utf8'));
  if ('reason' in r) assert.fail(r.reason);
  assert.equal(WebAssembly.validate(r.wasm), true);
});

// RFC 0122 X3, Decision 2: == and != on two Text values compare the lengths, then the bytes.
test('== on equal Text values is true, and != on different lengths is true (X3)', async () => {
  assert.equal(await output('main io{if"a"=="a"{print 1}else{print 0}}'), '1\n');
  assert.equal(await output('main io{if"a"!="ab"{print 1}else{print 0}}'), '1\n');
});

test('== compares the bytes, so equal lengths with different bytes are not equal (X3)', async () => {
  assert.equal(await output('main io{if"ab"=="ac"{print 1}else{print 0}}'), '0\n');
  assert.equal(await output('main io{if"ab"!="ac"{print 1}else{print 0}}'), '1\n');
});

test('== of two empty literals is true (X3, Decision 4)', async () => {
  assert.equal(await output('main io{if""==""{print 1}else{print 0}}'), '1\n');
});

test('== of a var of Text with a literal reads the var slots (X2, X3)', async () => {
  assert.equal(await output('main io{var w="ab"if w=="ab"{print 1}else{print 0}}'), '1\n');
});

// The number of functions in a module, read from its function section (section id 3).
function functionCount(wasm: Uint8Array): number {
  const u32 = (at: number): [number, number] => {
    let value = 0;
    let shift = 0;
    let i = at;
    for (;;) {
      const b = wasm[i++];
      value |= (b & 0x7f) << shift;
      shift += 7;
      if ((b & 0x80) === 0) return [value, i];
    }
  };
  let i = 8;
  while (i < wasm.length) {
    const id = wasm[i++];
    const [size, body] = u32(i);
    if (id === 3) return u32(body)[0];
    i = body + size;
  }
  return -1;
}

function compileBytes(text: string): Uint8Array {
  const r = compile(Buffer.from(text, 'utf8'));
  if ('reason' in r) assert.fail(`expected a module for ${text}: ${r.reason}`);
  return r.wasm;
}

test('the equality helper is added only to a module that compares Text (Decision 2)', () => {
  const withInt = functionCount(compileBytes('main io{if 1==1{print 1}else{print 0}}'));
  const withText = functionCount(compileBytes('main io{if"a"=="a"{print 1}else{print 0}}'));
  assert.equal(withText, withInt + 1);
});

test('two == on Text in one module share one helper (Decision 2)', () => {
  const one = functionCount(compileBytes('main io{if"a"=="a"{print 1}else{print 0}}'));
  const two = functionCount(compileBytes('main io{if"a"=="a"{print 1}if"b"!="c"{print 0}}'));
  assert.equal(two, one);
});

test('two compiles of a module that compares Text give identical bytes (Decision 2)', () => {
  const text = 'main io{var w="ab"if w=="ab"{print 1}else{print 0}}';
  assert.deepEqual(compileBytes(text), compileBytes(text));
});

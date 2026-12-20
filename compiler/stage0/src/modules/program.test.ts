// Build and run of several files (RFC 0117 MD8; subtask 10). Each case writes its files to a temporary
// directory, compiles main.gl with compileProgram, and runs the result as `run` does (toolkit/run.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile, type Compiled } from '../compile.ts';
import { run } from '../../../../toolkit/run.ts';
import { compileProgram } from './program.ts';

// Writes each file to a new directory and compiles its main.gl with the modules in that directory.
function compileIn(files: Record<string, string>): Compiled {
  const dir = mkdtempSync(join(tmpdir(), 'glyph-prog-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const read = (p: string): Buffer | undefined => (existsSync(p) ? Buffer.from(readFileSync(p)) : undefined);
  return compileProgram({ path: join(dir, 'main.gl'), source: Buffer.from(files['main.gl'], 'utf8') }, read);
}

// The wasm of a compiled program. A reason fails the test.
function wasmOf(c: Compiled): Uint8Array {
  if (!('wasm' in c)) assert.fail(c.reason);
  return c.wasm;
}

test('mod/use-one: main uses util and prints f(1), the same output as one file, which is 2 (MD8)', async () => {
  const wasm = wasmOf(compileIn({ 'main.gl': 'use util main io{print f(1)}', 'util.gl': 'f(a Int)Int{return a+1}' }));
  const r = await run(wasm);
  const single = await run(wasmOf(compile(Buffer.from('f(a Int)Int{return a+1}main io{print f(1)}'))));
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout, single.stdout);
  assert.equal(r.stdout.trim(), '2');
});

test('mod/use-chain: main uses a, a uses b, and prints f(1) = g(1) = 2 with exit 0 (MD8)', async () => {
  const wasm = wasmOf(compileIn({
    'main.gl': 'use a main io{print f(1)}',
    'a.gl': 'use b f(a Int)Int{return g(a)}',
    'b.gl': 'g(a Int)Int{return a*2}',
  }));
  const r = await run(wasm);
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout.trim(), '2');
});

test('the same files give byte-identical output on two compiles (RFC 0020)', () => {
  const files = {
    'main.gl': 'use a main io{print f(1)}',
    'a.gl': 'use b f(a Int)Int{return g(a)}',
    'b.gl': 'g(a Int)Int{return a*2}',
  };
  assert.deepEqual(wasmOf(compileIn(files)), wasmOf(compileIn(files)));
});

test('a program with no use line compiles to the same bytes as compile does', () => {
  const text = 'f(a Int)Int{return a+1}main io{print f(1)}';
  assert.deepEqual(wasmOf(compileIn({ 'main.gl': text })), wasmOf(compile(Buffer.from(text))));
});

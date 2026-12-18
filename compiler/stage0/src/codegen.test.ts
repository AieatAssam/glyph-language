// Tests for the walking-skeleton compile path (RFC 0014 subtask 6, stage 3): compile() then generate().
// Each program that compiles is validated and run through the toolkit, and its stdout is compared.
// Sources are in canonical layout with no final LF (RFC 0104 rules 3 and 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { run } from '../../../toolkit/run.ts';
import { validate } from '../../../toolkit/validate.ts';
import { compile } from './compile.ts';

function wasmOf(text: string): Uint8Array {
  const c = compile(Buffer.from(text, 'utf8'));
  if (!('wasm' in c)) assert.fail(c.reason);
  return c.wasm;
}

function reasonOf(text: string): string {
  const c = compile(Buffer.from(text, 'utf8'));
  if ('wasm' in c) assert.fail('expected no module');
  return c.reason;
}

test('the walking-skeleton program compiles to a valid WASI command module', () => {
  assert.ok(validate(wasmOf('main io{print 1}')).ok);
});

test('main io{print 1} prints 1 and a newline, with status 0 and no stderr', async () => {
  const r = await run(wasmOf('main io{print 1}'));
  assert.equal(r.stdout, '1\n');
  assert.equal(r.stderr, '');
  assert.equal(r.exitCode, 0);
});

test('main io{print 1} (RFC 0104 form) prints 1 and a newline, with status 0', async () => {
  const r = await run(wasmOf('main io{print 1}'));
  assert.equal(r.stdout, '1\n');
  assert.equal(r.exitCode, 0);
});

test('the largest Int prints in full, and 0 prints as 0', async () => {
  assert.equal((await run(wasmOf('main io{print 9223372036854775807}'))).stdout, '9223372036854775807\n');
  assert.equal((await run(wasmOf('main io{print 0}'))).stdout, '0\n');
});

test('a CR LF line end is refused, since CR is not allowed (RFC 0104 rule 2)', () => {
  assert.equal('wasm' in compile(Buffer.from('main io{print 1}\r\n', 'utf8')), false);
});

test('a call statement other than print parses (RFC 0104 stmt) and codegen refuses it by name', () => {
  assert.match(reasonOf('main io{show(1)}'), /not generated yet/);
});

test('a function other than main is refused', () => {
  assert.match(reasonOf('go io{print 1}'), /must be main, not go/);
});

test('a literal above the Int range is refused, not wrapped', () => {
  assert.match(reasonOf('main io{print 9223372036854775808}'), /above the Int range/);
});

test('a lexical error gives a reason with its code and byte offset', () => {
  // Canonical layout (RFC 0104 rule 4), so the tab at byte 16 is the first error.
  assert.equal(reasonOf('main io{print 1}\t'), 'lexical error E0001 at byte 16');
});

test('a syntax error gives a reason with E0100 and the byte offset (RFC 0104 G2: return is last)', () => {
  // return is not last, so the error is at print, at byte 15.
  assert.equal(reasonOf('main io{return print 1}'), 'E0100 at byte 15');
});

test('print of a text literal prints its value and a LF (RFC 0104 rule 9)', async () => {
  assert.equal((await run(wasmOf('main io{print"a\\"b\\\\c"}'))).stdout, 'a"b\\c\n');
  assert.equal((await run(wasmOf('main io{print"a\nb"}'))).stdout, 'a\nb\n');
});

test('let then print of a name prints the value', async () => {
  assert.equal((await run(wasmOf('main io{let _a9=2 print _a9}'))).stdout, '2\n');
});

// RFC 0114 subtask 6: input() lowers to read_int, and only a program that calls input imports fd_read.
test('a program that calls input imports fd_read (RFC 0114 I3)', () => {
  const imports = validate(wasmOf('main io{print input()}')).imports;
  assert.ok(imports.some((i) => i.module === 'wasi_snapshot_preview1' && i.name === 'fd_read'));
});

test('a program with no input call imports no fd_read (RFC 0114 Conflicts 4)', () => {
  const imports = validate(wasmOf('main io{print 1}')).imports;
  assert.equal(imports.some((i) => i.name === 'fd_read'), false);
});

test('main io{print input()} echoes one integer from stdin (RFC 0114 input-echo)', async () => {
  const r = await run(wasmOf('main io{print input()}'), { stdin: '42\n' });
  assert.equal(r.stdout, '42\n');
  assert.equal(r.exitCode, 0);
});

test('input() at end of input traps input with status 1 (RFC 0114 I5a)', async () => {
  const r = await run(wasmOf('main io{print input()}'), { stdin: '' });
  assert.equal(r.stderr, 'trap: input\n');
  assert.equal(r.exitCode, 1);
});

test('input() as a statement drops its value and leaves the stack balanced', async () => {
  const r = await run(wasmOf('main io{input()print 2}'), { stdin: '5\n' });
  assert.equal(r.stdout, '2\n');
  assert.equal(r.exitCode, 0);
});

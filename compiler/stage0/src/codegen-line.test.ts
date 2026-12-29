// RFC 0127 subtask 6: line() lowers to read_line, and the import rule holds (L3, L5, L7; Conflicts 4). A program
// that calls line() imports fd_read and fd_write. A program that does not call line() keeps its bytes.
// The four run rows (echo, empty, no-lf, eof) are the conformance files under conformance/text-line/.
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

const WASI = 'wasi_snapshot_preview1';

test('a program that calls line() imports fd_read and fd_write (RFC 0127 Conflicts 4)', () => {
  const names = validate(wasmOf('main io{print line()}')).imports.filter((i) => i.module === WASI).map((i) => i.name);
  assert.ok(names.includes('fd_read'), `imports are ${names.join(', ')}`);
  assert.ok(names.includes('fd_write'), `imports are ${names.join(', ')}`);
});

test('main io{print 1} imports no fd_read (no line(), no new import)', () => {
  // codegen-more.test.ts pins this program's hash to 7b57d3bb...; that pin already fails on this tree before
  // this change (see the PR body), so this test checks the import rule and not the hash.
  const names = validate(wasmOf('main io{print 1}')).imports.map((i) => i.name);
  assert.ok(!names.includes('fd_read'), `imports are ${names.join(', ')}`);
});

test('row echo: main io{print line()} with stdin hi LF prints hi LF, exit 0', async () => {
  const r = await run(wasmOf('main io{print line()}'), { stdin: 'hi\n' });
  assert.equal(r.stdout, 'hi\n');
  assert.equal(r.exitCode, 0);
});

test('row empty: stdin LF prints LF, exit 0', async () => {
  const r = await run(wasmOf('main io{print line()}'), { stdin: '\n' });
  assert.equal(r.stdout, '\n');
  assert.equal(r.exitCode, 0);
});

test('row no-lf: stdin ab with no LF prints ab LF, exit 0', async () => {
  const r = await run(wasmOf('main io{print line()}'), { stdin: 'ab' });
  assert.equal(r.stdout, 'ab\n');
  assert.equal(r.exitCode, 0);
});

test('row eof: empty stdin traps input, exit 1', async () => {
  const r = await run(wasmOf('main io{print line()}'), { stdin: '' });
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, 'trap: input\n');
  assert.equal(r.exitCode, 1);
});

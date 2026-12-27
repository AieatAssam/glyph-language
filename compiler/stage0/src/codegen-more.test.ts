// RFC 0129 subtask 4: more() lowers to read_more, and the byte reader is imported when either built-in is
// called (M1, M3; RFC 0129 Conflicts 3 and 4). The pins below are the bytes of programs that call neither
// built-in or only input(): they must not change when more() is added.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { run } from '../../../toolkit/run.ts';
import { validate } from '../../../toolkit/validate.ts';
import { compile } from './compile.ts';

function wasmOf(text: string): Uint8Array {
  const c = compile(Buffer.from(text, 'utf8'));
  if (!('wasm' in c)) assert.fail(c.reason);
  return c.wasm;
}

function sha(text: string): string {
  return createHash('sha256').update(wasmOf(text)).digest('hex');
}

const FD_READ = 'fd_read';

test('a program that calls more imports fd_read (RFC 0129 Conflicts 3)', () => {
  const imports = validate(wasmOf('main io{if more(){print 1}}')).imports;
  assert.ok(imports.some((i) => i.module === 'wasi_snapshot_preview1' && i.name === FD_READ));
});

test('a program with neither built-in is byte-identical to the pre-RFC 0129 output', () => {
  // Re-pinned for RFC 0124: the trap table gained the byte-range kind, so every program's bytes moved.
  assert.equal(sha('main io{print 1}'), '156fd0c1c54ef0fa999aaf81aeb8470e8dc9d92b4b2b81cac168018d3cf12f8d');
});

test('a program with only input() is byte-identical to the pre-RFC 0129 output', () => {
  assert.deepEqual({
    a: sha('main io{print input()}'),
    b: sha('main io{input()print 2}'),
    c: sha('main io{var s=0 while s<3{s=s+input()}print s}'),
  }, {
    a: 'b704df1795320a3969beac848b9df049892778b87a4763676b2a52ed464a726b',
    b: 'd7b9af7d4d1dca1a7b0d6cb321accccc22d473d49c9942717643639c4ea17b8a',
    c: '7dcdba4cf36c2bb78a3d44a1073f0018285183b4cf83094e85c347d8f89ba8e5',
  });
});

test('more() with no input() call imports fd_read once and is valid', () => {
  const r = validate(wasmOf('main io{if more(){print 1}else{print 0}}'));
  assert.ok(r.ok);
  assert.equal(r.imports.filter((i) => i.name === FD_READ).length, 1);
});

test('main io{if more(){print 1}else{print 0}} prints 0 on empty input', async () => {
  const r = await run(wasmOf('main io{if more(){print 1}else{print 0}}'), { stdin: '' });
  assert.equal(r.stdout, '0\n');
  assert.equal(r.exitCode, 0);
});

test('main io{if more(){print 1}else{print 0}} prints 1 on junk input', async () => {
  const r = await run(wasmOf('main io{if more(){print 1}else{print 0}}'), { stdin: 'x\n' });
  assert.equal(r.stdout, '1\n');
  assert.equal(r.exitCode, 0);
});

test('more() then input() in one program share one reader (RFC 0129 M7)', async () => {
  const r = await run(wasmOf('main io{if more(){print input()}}'), { stdin: ' 7\n' });
  assert.equal(r.stdout, '7\n');
  assert.equal(r.exitCode, 0);
});

test('a more() in a called function (not main) is generated and returns its Bool', async () => {
  const src = 'f Bool io{return more()}main io{if f(){print 1}else{print 0}}';
  const r = await run(wasmOf(src), { stdin: '3\n' });
  assert.equal(r.stdout, '1\n');
  assert.equal(r.exitCode, 0);
});

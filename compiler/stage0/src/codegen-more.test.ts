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
  assert.equal(sha('main io{print 1}'), '7b57d3bb85ca7451c08840704aa57a0e78dcd6b77eb11b8d9bf5fe2b9934c47f');
});

test('a program with only input() is byte-identical to the pre-RFC 0129 output', () => {
  assert.deepEqual({
    a: sha('main io{print input()}'),
    b: sha('main io{input()print 2}'),
    c: sha('main io{var s=0 while s<3{s=s+input()}print s}'),
  }, {
    a: '0ab0a96f688c70057d20f5428efa916dd9b4d3058ed8ff8b850bfdc6efd0d45c',
    b: 'c79e777ef633ee3708ae1b304861f8f91fdaad1f4d39dbb8c1c85c3016b9e455',
    c: '33cbc14e8baaba53223593ac3c4247a65b13f12e693e75ff5e51ea39e019cbde',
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

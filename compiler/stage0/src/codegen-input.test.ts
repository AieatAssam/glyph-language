// RFC 0129 subtask 5: more() and input() in one program share one lookahead cell (M7). After more()
// returns true, input() reads the byte more() found. After more() returns false, input() traps input
// (RFC 0114 I5a). Sources are in canonical layout with no final LF (RFC 0104 rules 3 and 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { run } from '../../../toolkit/run.ts';
import { compile } from './compile.ts';

function wasmOf(text: string): Uint8Array {
  const c = compile(Buffer.from(text, 'utf8'));
  if (!('wasm' in c)) assert.fail(c.reason);
  return c.wasm;
}

test('more() then input(): input reads the byte more() found (RFC 0129 M7)', async () => {
  const r = await run(wasmOf('main io{if more(){print input()}}'), { stdin: ' 7\n' });
  assert.equal(r.stdout, '7\n');
  assert.equal(r.stderr, '');
  assert.equal(r.exitCode, 0);
});

test('more() true on a bare digit, then input(): the digit is not lost (RFC 0129 M3c, M7)', async () => {
  const r = await run(wasmOf('main io{if more(){print input()}}'), { stdin: '42\n' });
  assert.equal(r.stdout, '42\n');
  assert.equal(r.exitCode, 0);
});

test('more() false, then input() traps input (RFC 0129 M7, RFC 0114 I5a)', async () => {
  const r = await run(wasmOf('main io{if more(){print 1}print input()}'), { stdin: '' });
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, 'trap: input\n');
  assert.equal(r.exitCode, 1);
});

test('more() false after blanks, then input() traps input (RFC 0129 M3a, M7)', async () => {
  const r = await run(wasmOf('main io{if more(){print 1}print input()}'), { stdin: ' \t\r\n' });
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, 'trap: input\n');
  assert.equal(r.exitCode, 1);
});

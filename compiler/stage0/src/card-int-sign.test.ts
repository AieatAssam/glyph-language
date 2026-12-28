// RFC 0125 subtask 3: the rule the card's Int line states (RFC 0109 E2) is pinned in the stage0 compiler.
// `/` truncates toward zero and `%` takes the sign of its left operand. Its example is examples/card-int-sign.gl.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { checkRecord } from './check.ts';
import { compile } from './compile.ts';
import { run } from '../../../toolkit/run.ts';

test('card-int-sign: / truncates toward zero and % takes the left sign (RFC 0109 E2)', async () => {
  const compiled = compile(Buffer.from('main io{print -7/2 print -7%3 print 7%-3}', 'utf8'));
  assert.ok('wasm' in compiled);
  const r = await run(compiled.wasm);
  assert.equal(r.stdout, '-3\n-1\n1\n');
  assert.equal(r.exitCode, 0);
});

test('card-int-sign-type: % yields Int, so and rejects it with E0200 at bytes 19 to 22', () => {
  const line = checkRecord(Buffer.from('main io{print -7%3 and true}', 'utf8'));
  assert.deepEqual(line === null ? null : JSON.parse(line.trim()), { code: 'E0200', span: { start: 19, end: 22 } });
});

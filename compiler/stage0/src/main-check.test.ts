// Tests for `check FILE` in the entry point (RFC 0109 subtask 20; RFC 0004 sections 2 and 3). main.ts runs
// on import, so each case starts it as a child process, the way bin/glyphc does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAIN = fileURLToPath(new URL('./main.ts', import.meta.url));

// Writes the source into a fresh directory, runs check on it, and returns the status and both streams.
function check(text: string): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), 'glyph-check-'));
  const file = join(dir, 'prog.gl');
  writeFileSync(file, text);
  const p = spawnSync(process.execPath, [MAIN, 'check', file], { encoding: 'utf8' });
  return { status: p.status, stdout: p.stdout, stderr: p.stderr };
}

test('check of a clean program exits 0 with no output and no no-front-end line (RFC 0109 subtask 20)', () => {
  const r = check('main io{put 1}');
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.doesNotMatch(r.stderr, /no front end yet|E\d{4}/);
});

test('check of a syntax error writes its record on standard error and exits 1 (RFC 0004 section 3)', () => {
  const r = check('main io{put 1 2}');
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /"code":"E0100"/);
});

test('check of a false example writes the E0202 record and exits 1 (RFC 0109 EX3)', () => {
  const r = check('f Int{ret 1}ex 1==2 main io{put f()}');
  assert.equal(r.status, 1);
  assert.deepEqual(JSON.parse(r.stderr.trim()), { code: 'E0202', span: { start: 12, end: 19 } });
});

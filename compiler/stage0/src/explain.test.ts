// Tests for `glyphc explain CODE` (RFC 0112 D7; id diag/v9-explain). The pure function is tested
// with a fixture and the built-in copy of the catalogue. The command is run by bin/glyphc from an
// empty directory outside the repository, so the words must come from the binary, not from the disk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOGUE } from './catalogue-data.ts';
import { explainLine } from './explain.ts';
import { run } from './cli.ts';

const SPEC = fileURLToPath(new URL('../../../spec/errors.json', import.meta.url));
const GLYPHC = fileURLToPath(new URL('../../../bin/glyphc', import.meta.url));

const E0006_LINE =
  '{"code":"E0006","message":"integer literal has a leading zero",' +
  '"meaning":"an integer literal starts with 0 and has more digits"}';

test('diag/v9-explain: the built-in catalogue equals spec/errors.json by deep comparison', () => {
  assert.deepEqual(CATALOGUE, JSON.parse(readFileSync(SPEC, 'utf8')));
});

test('diag/v9-explain: E0006 gives exactly its catalogue entry, with code, message and meaning in that order', () => {
  assert.equal(explainLine(CATALOGUE, 'E0006'), E0006_LINE);
});

test('diag/v9-explain: a code with no entry gives null', () => {
  assert.equal(explainLine(CATALOGUE, 'E0999'), null);
});

test('diag/v9-explain: a retired entry adds "retired":true after meaning', () => {
  const fixture = [{ code: 'E0101', message: 'm', meaning: 'x', retired: true }];
  assert.equal(
    explainLine(fixture, 'E0101'),
    '{"code":"E0101","message":"m","meaning":"x","retired":true}',
  );
});

test('diag/v9-explain: run writes the line and a line feed to stdout, and exits 0', () => {
  const out: string[] = [];
  const err: string[] = [];
  const code = run(['explain', 'E0006'], {
    stdout: { write: (t: string) => out.push(t) },
    stderr: { write: (t: string) => err.push(t) },
  });
  assert.equal(code, 0);
  assert.equal(out.join(''), E0006_LINE + '\n');
  assert.equal(err.join(''), '');
});

test('diag/v9-explain: run with a code that has no entry writes nothing and exits 1', () => {
  const out: string[] = [];
  const err: string[] = [];
  const code = run(['explain', 'E0999'], {
    stdout: { write: (t: string) => out.push(t) },
    stderr: { write: (t: string) => err.push(t) },
  });
  assert.equal(code, 1);
  assert.equal(out.join(''), '');
  assert.equal(err.join(''), '');
});

test('diag/v9-explain: bin/glyphc explain works from an empty directory outside the repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'glyphc-explain-'));
  try {
    const hit = spawnSync(GLYPHC, ['explain', 'E0006'], { cwd: dir, encoding: 'utf8' });
    assert.equal(hit.status, 0, hit.stderr);
    assert.equal(hit.stdout, E0006_LINE + '\n');
    assert.equal(hit.stderr, '');

    const miss = spawnSync(GLYPHC, ['explain', 'E0999'], { cwd: dir, encoding: 'utf8' });
    assert.equal(miss.status, 1, miss.stderr);
    assert.equal(miss.stdout, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

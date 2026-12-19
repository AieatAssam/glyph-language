// Tests for `check --module FILE` and the gate of `check FILE` in the entry point (RFC 0117 MD5, MD6).
// main.ts runs on import, so each case starts it as a child process, from a directory holding the
// files, with relative paths as the conformance runner gives them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAIN = fileURLToPath(new URL('./main.ts', import.meta.url));

// Writes each named file into a fresh directory, runs glyphc there with args, and returns its result.
function glyphcIn(files: Record<string, string>, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), 'glyph-mod-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const p = spawnSync(process.execPath, [MAIN, ...args], { cwd: dir, encoding: 'utf8' });
  return { status: p.status, stdout: p.stdout, stderr: p.stderr };
}

test('mod/check-module: check --module util.gl on f(a Int)Int{return a+1} exits 0 with no output', () => {
  const r = glyphcIn({ 'util.gl': 'f(a Int)Int{return a+1}' }, ['check', '--module', 'util.gl']);
  assert.deepEqual(r, { status: 0, stdout: '', stderr: '' });
});

test('check --module on a module with a main writes E0300 at main and exits 1 (MD5)', () => {
  const r = glyphcIn({ 'a.gl': 'main io{}' }, ['check', '--module', 'a.gl']);
  assert.equal(r.status, 1);
  assert.equal(r.stderr, '{"code":"E0300","span":{"start":0,"end":4}}\n');
});

test('check main.gl on the use util program exits 0 with no output (MD3, MD6)', () => {
  const r = glyphcIn(
    { 'main.gl': 'use util main io{print f(1)}', 'util.gl': 'f(a Int)Int{return a+1}' },
    ['check', 'main.gl'],
  );
  assert.deepEqual(r, { status: 0, stdout: '', stderr: '' });
});

test('mod/err-missing: check main.gl with use zz and no zz.gl writes E0305 at zz and exits 1', () => {
  const r = glyphcIn({ 'main.gl': 'use zz main io{}' }, ['check', 'main.gl']);
  assert.equal(r.status, 1);
  assert.equal(r.stderr, '{"code":"E0305","span":{"start":4,"end":6}}\n');
});

test('check main.gl with a name a module does not export is E0301 at the name (MD3)', () => {
  const r = glyphcIn(
    { 'main.gl': 'use a main io{print g(1)}', 'a.gl': 'use b f(a Int)Int{return g(a)}', 'b.gl': 'g(a Int)Int{return a*2}' },
    ['check', 'main.gl'],
  );
  assert.equal(r.status, 1);
  assert.equal(r.stderr, '{"code":"E0301","span":{"start":20,"end":21}}\n');
});

test('check --module with no path, or with a non-source path, keeps the usage and E0010 rules', () => {
  assert.equal(glyphcIn({}, ['check', '--module']).status, 2);
  const r = glyphcIn({}, ['check', '--module', 'prog.txt']);
  assert.equal(r.status, 1);
  assert.equal(r.stderr, '{"code":"E0010","span":{"start":0,"end":0}}\n');
});

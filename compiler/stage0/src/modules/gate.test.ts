// Tests for the gate (RFC 0117 MD6). The files are in-memory text, so no file is read from disk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import type { Diagnostic } from '../diagnostic.ts';
import { checkProgram } from '../check/program.ts';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { gateRecord, moduleCheck } from './gate.ts';

// The module's own check (MD5) for these tests: lex, parse, then the program pass in module mode.
function ownCheck(source: Buffer): Diagnostic | null {
  const { tokens, error } = lex(source);
  if (error !== null) return { code: error.code, span: { start: error.start, end: error.end } };
  const parsed = parse(tokens);
  if (!('tree' in parsed)) {
    return { code: parsed.error.code, span: { start: parsed.error.start, end: parsed.error.end } };
  }
  return checkProgram(parsed.tree, tokens[tokens.length - 1].start, { module: true });
}

// An in-memory reader over files (path to text). It records every path it is asked for.
function reader(files: Record<string, string>) {
  const reads: string[] = [];
  const read = (path: string): Buffer | undefined => {
    reads.push(path);
    return path in files ? Buffer.from(files[path], 'utf8') : undefined;
  };
  return { read, reads };
}

// The gate of the entry main.gl with the given text, over the given modules. The entry is on disk
// in real use, so the reader holds it too: a `use main` in a module is a cycle, not a missing file.
function gateOf(entry: string, files: Record<string, string> = {}) {
  const { read, reads } = reader({ 'main.gl': entry, ...files });
  const result = gateRecord('main.gl', Buffer.from(entry, 'utf8'), read, moduleCheck(read, ownCheck));
  return { result, reads };
}

test('mod/err-missing: a use of a file that is not there is E0305 at its NAME (MD2, MD6)', () => {
  assert.deepEqual(gateOf('use zz main io{}'), {
    result: { code: 'E0305', span: { start: 4, end: 6 } },
    reads: ['zz.gl'],
  });
});

test('mod/err-main-in-module: a module with a main fails its check, so the use is E0305 (MD5, MD6)', () => {
  assert.deepEqual(gateOf('use a main io{}', { 'a.gl': 'main io{}' }).result, {
    code: 'E0305',
    span: { start: 4, end: 5 },
  });
});

test('mod/err-cycle: the file that closes a cycle reports E0305 at its use; the entry reports at its use (Conflict 3)', () => {
  const files = { 'a.gl': 'use main f{}' };
  assert.deepEqual(gateOf('use a main io{}', files), {
    result: { code: 'E0305', span: { start: 4, end: 5 } },
    reads: ['a.gl', 'main.gl'],
  });
  const { read } = reader({ 'main.gl': 'use a main io{}', ...files });
  const own = moduleCheck(read, ownCheck);
  assert.deepEqual(own('a.gl', Buffer.from(files['a.gl'], 'utf8'), ['main.gl']), {
    code: 'E0305',
    span: { start: 4, end: 8 },
  });
});

test('a cycle that does not pass through the entry is reported at the entry\'s use (MD6)', () => {
  const got = gateOf('use a main io{}', { 'a.gl': 'use b f{}', 'b.gl': 'use a g{}' });
  assert.deepEqual(got.result, { code: 'E0305', span: { start: 4, end: 5 } });
  // b's gate reads a.gl again, finds it in progress, and stops there.
  assert.deepEqual(got.reads, ['a.gl', 'b.gl', 'a.gl']);
});

test('mod/err-not-transitive: the gate walks a\'s uses to b, and b passes; the gate of main is clean (MD3)', () => {
  // E0301 for g is not a gate error: main does not see b's names, and the scope of main (subtask 4)
  // reports it. The gate itself passes because a and b pass.
  const got = gateOf('use a main io{print g(1)}', {
    'a.gl': 'use b f(a Int)Int{return g(a)}',
    'b.gl': 'g(a Int)Int{return a*2}',
  });
  assert.equal(got.result, null);
  assert.deepEqual(got.reads, ['a.gl', 'b.gl']);
});

test('a module that passes its own check and its own gate lets the entry pass (MD5)', () => {
  assert.equal(gateOf('use util main io{print f(1)}', { 'util.gl': 'f(a Int)Int{return a+1}' }).result, null);
});

test('a failure below a module fails that module, so the entry\'s use is E0305 (MD6, transitive)', () => {
  assert.deepEqual(gateOf('use a main io{}', { 'a.gl': 'use zz f{}' }), {
    result: { code: 'E0305', span: { start: 4, end: 5 } },
    reads: ['a.gl', 'zz.gl'],
  });
});

test('the first failing use in source order is reported, and later uses are not checked', () => {
  assert.deepEqual(gateOf('use a use zz main io{}', { 'a.gl': 'main io{}' }), {
    result: { code: 'E0305', span: { start: 4, end: 5 } },
    reads: ['a.gl'],
  });
  assert.deepEqual(gateOf('use zz use a main io{}', { 'a.gl': 'main io{}' }).result, {
    code: 'E0305',
    span: { start: 4, end: 6 },
  });
});

test('a module that does not parse fails its own check, so the use is E0305 (MD5, MD6)', () => {
  assert.deepEqual(gateOf('use a main io{}', { 'a.gl': 'main io{' }).result, {
    code: 'E0305',
    span: { start: 4, end: 5 },
  });
});

test('mod/use-reserved: a reserved NAME is E0300 at the name, and no file is read (MD2)', () => {
  assert.deepEqual(gateOf('use Int main io{}'), {
    result: { code: 'E0300', span: { start: 4, end: 7 } },
    reads: [],
  });
});

test('an entry that does not lex or parse has no uses the gate can read, so the gate gives null', () => {
  assert.deepEqual(gateOf('main io{'), { result: null, reads: [] });
});

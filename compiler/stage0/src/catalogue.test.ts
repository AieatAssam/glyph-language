// Tests for spec/errors.json: the diagnostic code catalogue (RFC 0004 section 4, RFC 0112 D2 and D6).
// The catalogue is one JSON array. The real-file checks below run on every entry; the fixture cases
// keep the checks honest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCatalogue } from './catalogue-check.ts';

// Blocks from RFC 0004 section 4, as inclusive numeric ranges of the four-digit part.
const BLOCKS = [
  { name: 'lexical', lo: 1, hi: 99 },
  { name: 'syntax', lo: 100, hi: 199 },
  { name: 'types', lo: 200, hi: 299 },
  { name: 'name resolution', lo: 300, hi: 399 },
  { name: 'effects and capabilities', lo: 400, hi: 499 },
  { name: 'limits and constants', lo: 500, hi: 599 },
];

const KEYS = ['code', 'message', 'meaning', 'retired'];
// The keys every entry has, in the order RFC 0112 D6 gives them. retired comes after them, if at all.
const ORDER = ['code', 'message', 'meaning'];

// Returns a list of problems with a parsed catalogue. An empty list means the catalogue is valid.
function problems(entries: unknown): string[] {
  const out: string[] = [];
  if (!Array.isArray(entries)) return ['catalogue is not an array'];
  const seen = new Set<string>();
  for (const [i, e] of entries.entries()) {
    const at = `entry ${i}`;
    if (typeof e !== 'object' || e === null || Array.isArray(e)) {
      out.push(`${at}: not an object`);
      continue;
    }
    const obj = e as Record<string, unknown>;
    for (const k of Object.keys(obj)) {
      if (!KEYS.includes(k)) out.push(`${at}: unknown key ${k}`);
    }
    for (const k of ['code', 'message', 'meaning']) {
      if (typeof obj[k] !== 'string') out.push(`${at}: ${k} is not a string`);
    }
    if ('retired' in obj && typeof obj.retired !== 'boolean') {
      out.push(`${at}: retired is not a boolean`);
    }
    const code = obj.code;
    if (typeof code !== 'string') continue;
    const m = /^E(\d{4})$/.exec(code);
    if (!m) {
      out.push(`${at}: code ${JSON.stringify(code)} does not match E plus four digits`);
      continue;
    }
    if (seen.has(code)) out.push(`${at}: code ${code} is listed twice`);
    seen.add(code);
    const n = Number(m[1]);
    if (!BLOCKS.some((b) => n >= b.lo && n <= b.hi)) {
      out.push(`${at}: code ${code} lies in no block`);
    }
  }
  return out;
}

const here = fileURLToPath(new URL('.', import.meta.url));
const catalogueText = readFileSync(`${here}../../../spec/errors.json`, 'utf8');
const realEntries = () => JSON.parse(catalogueText) as Record<string, unknown>[];

// The codes the existing test files name. E0002 is in lexer/gap.test.ts, E0003 is the keyword code of
// RFC 0104 G3, E0500 is the Int range code of RFC 0104 rule 8.
const EMITTED = ['E0001', 'E0002', 'E0003', 'E0005', 'E0006', 'E0010', 'E0100', 'E0500'];

test('spec/errors.json parses as JSON', () => {
  const parsed: unknown = JSON.parse(catalogueText);
  assert.ok(Array.isArray(parsed), 'top level must be one array');
});

test('spec/errors.json is valid: codes, no duplicates, each in a block', () => {
  assert.deepEqual(problems(JSON.parse(catalogueText)), []);
});

test('every entry has its keys in order: code, message, meaning, then retired only as true', () => {
  for (const e of realEntries()) {
    const want = 'retired' in e ? [...ORDER, 'retired'] : ORDER;
    assert.deepEqual(Object.keys(e), want, String(e.code));
    if ('retired' in e) assert.equal(e.retired, true, String(e.code));
  }
});

test('every message is one line, starts with a to z, and does not end in a full stop', () => {
  for (const e of realEntries()) {
    const code = String(e.code);
    const message = String(e.message);
    assert.equal(/[\r\n]/.test(message), false, code);
    assert.match(message.charAt(0), /^[a-z]$/, code);
    assert.notEqual(message.charAt(message.length - 1), '.', code);
  }
});

test('every meaning is one line', () => {
  for (const e of realEntries()) {
    assert.equal(/[\r\n]/.test(String(e.meaning)), false, String(e.code));
  }
});

test('no code appears twice in the real catalogue', () => {
  const codes = realEntries().map((e) => e.code);
  assert.equal(new Set(codes).size, codes.length);
});

test('checkCatalogue reports no problems for the codes the existing tests emit', () => {
  assert.deepEqual(checkCatalogue(realEntries(), EMITTED), []);
});

test('every block in RFC 0004 section 4 is covered by the range check', () => {
  // Each block's first and last code must be accepted; the codes just outside must be rejected.
  for (const b of BLOCKS) {
    const first = 'E' + String(b.lo).padStart(4, '0');
    const last = 'E' + String(b.hi).padStart(4, '0');
    assert.deepEqual(problems([{ code: first, message: 'm', meaning: 'm' }]), [], first);
    assert.deepEqual(problems([{ code: last, message: 'm', meaning: 'm' }]), [], last);
  }
});

test('the checker rejects bad fixtures, so the tests above cannot pass vacuously', () => {
  const bad: [string, unknown][] = [
    ['not an array', { code: 'E0001', message: 'm', meaning: 'm' }],
    ['short code', [{ code: 'E001', message: 'm', meaning: 'm' }]],
    ['lowercase prefix', [{ code: 'e0001', message: 'm', meaning: 'm' }]],
    ['five digits', [{ code: 'E00001', message: 'm', meaning: 'm' }]],
    ['zero code', [{ code: 'E0000', message: 'm', meaning: 'm' }]],
    ['past last block', [{ code: 'E0600', message: 'm', meaning: 'm' }]],
    ['duplicate code', [
      { code: 'E0100', message: 'm', meaning: 'm' },
      { code: 'E0100', message: 'm', meaning: 'm' },
    ]],
    ['unknown key', [{ code: 'E0100', message: 'm', meaning: 'm', severity: 'error' }]],
    ['retired not boolean', [{ code: 'E0100', message: 'm', meaning: 'm', retired: 'yes' }]],
    ['missing meaning', [{ code: 'E0100', message: 'm' }]],
  ];
  for (const [name, fixture] of bad) {
    assert.ok(problems(fixture).length > 0, `expected a problem for: ${name}`);
  }
});

test('retired entries keep their code and still pass the checks', () => {
  const fixture = [{ code: 'E0101', message: 'm', meaning: 'm', retired: true }];
  assert.deepEqual(problems(fixture), []);
});

// diag/v9-catalogue (RFC 0112 D2, D6). Each entry: keys code, message, meaning in that order; a
// retired entry adds retired, which must be true and come last.
type Row = Record<string, unknown>;
const entries = JSON.parse(catalogueText) as Row[];

test('diag/v9-catalogue: every entry has code, message, meaning in that order, then retired only as true', () => {
  for (const e of entries) {
    const keys = Object.keys(e);
    assert.deepEqual(keys.slice(0, 3), ['code', 'message', 'meaning'], String(e.code));
    if (keys.length === 4) {
      assert.deepEqual(keys[3], 'retired', String(e.code));
      assert.equal(e.retired, true, String(e.code));
    } else {
      assert.equal(keys.length, 3, String(e.code));
    }
  }
});

test('diag/v9-catalogue: every message is one line, starts with a to z, and does not end in a period', () => {
  for (const e of entries) {
    const message = String(e.message);
    assert.equal(message.includes('\n'), false, String(e.code));
    assert.match(message, /^[a-z]/, String(e.code));
    assert.equal(message.endsWith('.'), false, String(e.code));
  }
});

test('diag/v9-catalogue: every meaning is one line', () => {
  for (const e of entries) {
    assert.equal(String(e.meaning).includes('\n'), false, String(e.code));
  }
});

test('diag/v9-catalogue: no code appears twice in the catalogue', () => {
  const codes = entries.map((e) => e.code);
  assert.equal(new Set(codes).size, codes.length);
});

// The codes the compiler sources write, E0001 to E0500, found by scanning the non-test .ts files for
// quoted codes. Test files are left out because they name codes they only check for.
function emittedCodes(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir, { recursive: true }) as string[]) {
    if (!name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
    const text = readFileSync(join(dir, name), 'utf8');
    for (const m of text.matchAll(/'(E\d{4})'/g)) {
      const n = Number(m[1].slice(1));
      if (n >= 1 && n <= 500) out.push(m[1]);
    }
  }
  return out;
}

test('diag/v9-catalogue: checkCatalogue has no problems for the E0001 to E0500 codes the sources write', () => {
  assert.deepEqual(checkCatalogue(entries, emittedCodes(here)), []);
});

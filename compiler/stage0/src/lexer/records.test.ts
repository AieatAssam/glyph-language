// Tests for lexical error records (RFC 0014 subtask 10; RFC 0112 D1 to D3): key order, no fix key,
// byte spans, and the catalogue. No file is written; the catalogue is only read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lex } from './index.ts';
import { lexErrorLine, lexErrorRecord } from './records.ts';

type Entry = { code: string; message: string; meaning: string };

const here = fileURLToPath(new URL('.', import.meta.url));
const catalogue = JSON.parse(readFileSync(`${here}../../../../spec/errors.json`, 'utf8')) as Entry[];

const CODES = ['E0001', 'E0005', 'E0006'];

test('a record has its keys in RFC 0112 order: code, span', () => {
  const line = lexErrorLine({ code: 'E0001', start: 4, end: 5 });
  assert.equal(line, '{"code":"E0001","span":{"start":4,"end":5}}');
  assert.deepEqual(Object.keys(JSON.parse(line)), ['code', 'span']);
});

test('the record has no fix key', () => {
  const record = lexErrorRecord({ code: 'E0005', start: 4, end: 5 });
  assert.equal('fix' in record, false);
  assert.equal('fix' in JSON.parse(lexErrorLine({ code: 'E0005', start: 4, end: 5 })), false);
});

test('the span is the byte offsets of the error, end exclusive, with no line or column', () => {
  const record = lexErrorRecord({ code: 'E0001', start: 4, end: 5 });
  assert.deepEqual(record.span, { start: 4, end: 5 });
});

test('a lexer error found by lex() gives the record with its byte offsets', () => {
  const bytes = Buffer.from('let a=1 let c=007', 'utf8');
  const { tokens, error } = lex(bytes);
  assert.deepEqual(tokens, []);
  assert.ok(error !== null);
  assert.deepEqual(lexErrorRecord(error), {
    code: 'E0006',
    span: { start: 14, end: 17 },
    fix: { span: { start: 14, end: 17 }, replacement: '7' },
  });
});

test('007 in main io{put 007} gives the record line with the fix 7 at bytes 12 to 15 (RFC 0104 rule 8)', () => {
  const { error } = lex(Buffer.from('main io{put 007}', 'utf8'));
  assert.ok(error !== null);
  assert.equal(
    lexErrorLine(error),
    '{"code":"E0006","span":{"start":12,"end":15},"fix":{"span":{"start":12,"end":15},"replacement":"7"}}',
  );
});

test('00 in main io{put 00} gives the record line with the fix 0 at bytes 12 to 14 (RFC 0104 rule 8)', () => {
  const { error } = lex(Buffer.from('main io{put 00}', 'utf8'));
  assert.ok(error !== null);
  assert.equal(
    lexErrorLine(error),
    '{"code":"E0006","span":{"start":12,"end":14},"fix":{"span":{"start":12,"end":14},"replacement":"0"}}',
  );
});

test('each lexer code is in spec/errors.json exactly once', () => {
  for (const code of CODES) {
    assert.equal(catalogue.filter((e) => e.code === code).length, 1, code);
  }
});

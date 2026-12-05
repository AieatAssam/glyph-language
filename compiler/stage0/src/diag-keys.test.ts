// Exact-key gate for diagnostic records (RFC 0112 D1, D3, D4; plan subtask 6, id diag/v9-keys).
// The conformance runner (tools/check/conformance.py) accepts extra keys, so this node test is the
// check that enforces the exact key sets (plan Conflict 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toJsonLine, type Diagnostic } from './diagnostic.ts';

// The three compile-error conformance tests of subtask 1 (RFC 0112 Test plan).
const TESTS = ['v9-fix-present', 'v9-no-fix', 'v9-order'];

// The three records of RFC 0112 Test plan, in the same order as TESTS.
const RFC_RECORDS = [
  '{"code":"E0006","span":{"start":12,"end":15},"fix":{"span":{"start":12,"end":15},"replacement":"7"}}',
  '{"code":"E0003","span":{"start":12,"end":15}}',
  '{"code":"E0006","span":{"start":12,"end":15},"fix":{"span":{"start":12,"end":15},"replacement":"7"}}',
];

const FORBIDDEN = ['severity', 'message', 'file', 'line', 'column'];

// The one record after the expect-errors marker of a conformance file.
function expectedRecord(name: string): string {
  const path = fileURLToPath(new URL(`../../../conformance/diag/${name}.test`, import.meta.url));
  const lines = readFileSync(path, 'utf8').split('\n');
  const at = lines.indexOf('--- expect-errors');
  assert.notEqual(at, -1, name);
  return lines[at + 1];
}

// Throws unless the record text has exactly the keys RFC 0112 D1 allows, in D1 order, and
// serialises back to itself. toJsonLine drops keys the Diagnostic type does not name, so the
// round trip also shows that the text has no extra key anywhere.
function assertExactKeys(text: string): void {
  assert.equal(toJsonLine(JSON.parse(text) as Diagnostic), text);
  const rec = JSON.parse(text) as Record<string, unknown>;
  const span = rec.span as Record<string, unknown>;
  assert.deepEqual(Object.keys(span), ['start', 'end']);
  if ('fix' in rec) {
    const fix = rec.fix as Record<string, unknown>;
    assert.deepEqual(Object.keys(rec), ['code', 'span', 'fix']);
    assert.deepEqual(Object.keys(fix), ['span', 'replacement']);
    assert.deepEqual(Object.keys(fix.span as object), ['start', 'end']);
  } else {
    assert.deepEqual(Object.keys(rec), ['code', 'span']);
  }
  for (const key of FORBIDDEN) assert.equal(text.includes(`"${key}"`), false, key);
}

test('diag/v9-keys: each compile-error test of subtask 1 has a record with exactly the D1 keys', () => {
  for (const name of TESTS) assertExactKeys(expectedRecord(name));
});

test('diag/v9-keys: each record of RFC 0112 Test plan matches its test file and has exact keys', () => {
  TESTS.forEach((name, i) => {
    assert.equal(RFC_RECORDS[i], expectedRecord(name), name);
    assertExactKeys(RFC_RECORDS[i]);
  });
});

test('diag/v9-keys: fix is absent when the record has none, and span has only start and end', () => {
  const noFix = JSON.parse(toJsonLine({ code: 'E0003', span: { start: 12, end: 15 } })) as Record<string, unknown>;
  assert.equal('fix' in noFix, false);
  assert.deepEqual(Object.keys(noFix.span as object), ['start', 'end']);
});

test('diag/v9-keys: the check is not vacuous: records with extra keys fail it', () => {
  assert.throws(() => assertExactKeys('{"code":"E0003","severity":"error","span":{"start":12,"end":15}}'));
  assert.throws(() => assertExactKeys('{"code":"E0003","span":{"start":12,"end":15,"line":1}}'));
  assert.throws(() =>
    assertExactKeys(
      '{"code":"E0006","span":{"start":12,"end":15},' +
        '"fix":{"span":{"start":12,"end":15,"column":5},"replacement":"7"}}',
    ),
  );
});

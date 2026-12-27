// The card line for getc (RFC 0133, Card). spec/card.md names getc once, on the line right after the
// line that names input().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const card = readFileSync(fileURLToPath(new URL('../../../../spec/card.md', import.meta.url)), 'utf8');
const lines = card.split('\n');
const GETC = 'getc(): Int io. Next byte of standard input, 0 to 255; -1 at end. Skips nothing; never traps.';

test('the getc card line is present exactly once', () => {
  assert.equal(lines.filter((l) => l === GETC).length, 1);
  assert.equal(lines.filter((l) => l.startsWith('getc(')).length, 1);
});

test('the getc card line directly follows the input line', () => {
  const at = lines.indexOf(GETC);
  assert.ok(at > 0, 'the getc line is in spec/card.md');
  assert.match(lines[at - 1], /\binput\(\)/);
});

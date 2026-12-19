// Tests for the parser skeleton and declarations (RFC 0104 grammar, G2, G4, G5, G9, G10, G12, G13;
// RFC 0109 L1, L3 and F1: a declaration has no `fail` mark). Each case lexes a source text, checks
// that lexing succeeded, and parses the tokens. Offsets are bytes from 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from './index.ts';

const parseText = (text: string) => {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null);
  return parse(tokens);
};

const e0100 = (start: number, end: number) => ({ error: { code: 'E0100', start, end } });

test('main io{} parses to one declaration with no parameters, an io mark and an empty block', () => {
  assert.deepEqual(parseText('main io{}'), {
    tree: {
      decls: [{
        kind: 'decl',
        name: { kind: 'ident', text: 'main', start: 0, end: 4 },
        params: null,
        result: null,
        io: { start: 5, end: 7 },
        body: { kind: 'block', stmts: [], start: 7, end: 9 },
        examples: [],
        start: 0,
        end: 9,
      }],
      uses: [],
      types: [],
    },
  });
});

test('a block whose only item is a bare return parses (G2: return is last)', () => {
  assert.deepEqual(parseText('g io{return}').tree?.decls[0].body, {
    kind: 'block',
    stmts: [{ kind: 'return', value: null, start: 5, end: 11 }],
    start: 4,
    end: 12,
  });
});

test('f(n Int)Int{} parses the parameter and the result type, with no mark', () => {
  // f0 (1 n2 sp3 Int4-6 )7 Int8-10 {11 }12
  assert.deepEqual(parseText('f(n Int)Int{}'), {
    tree: {
      decls: [{
        kind: 'decl',
        name: { kind: 'ident', text: 'f', start: 0, end: 1 },
        params: [{
          kind: 'param',
          name: { kind: 'ident', text: 'n', start: 2, end: 3 },
          type: { kind: 'ident', text: 'Int', start: 4, end: 7 },
          start: 2,
          end: 7,
        }],
        result: { kind: 'ident', text: 'Int', start: 8, end: 11 },
        io: null,
        body: { kind: 'block', stmts: [], start: 11, end: 13 },
        examples: [],
        start: 0,
        end: 13,
      }],
      uses: [],
      types: [],
    },
  });
});

test('f(n Int)Int{return n+1} parses, and its block holds the return value', () => {
  // The body runs from the { at 11 to the } at 22, which ends the text (length 23).
  const r = parseText('f(n Int)Int{return n+1}');
  assert.ok('tree' in r);
  const body = r.tree.decls[0].body;
  assert.deepEqual([body.start, body.end, body.stmts.length], [11, 23, 1]);
  assert.equal(body.stmts[0].kind, 'return');
});

test('a declaration with no parameters and no parentheses parses (RFC 0109 F1): f{}', () => {
  assert.deepEqual(parseText('f{}'), {
    tree: {
      decls: [{
        kind: 'decl',
        name: { kind: 'ident', text: 'f', start: 0, end: 1 },
        params: null,
        result: null,
        io: null,
        body: { kind: 'block', stmts: [], start: 1, end: 3 },
        examples: [],
        start: 0,
        end: 3,
      }],
      uses: [],
      types: [],
    },
  });
});

test('two declarations in a row need no separator, and the second starts at its own name', () => {
  const r = parseText('main io{}f io{}');
  assert.ok('tree' in r);
  assert.deepEqual(r.tree.decls.map((d) => d.name.text), ['main', 'f']);
  assert.deepEqual(r.tree.decls[1].io, { start: 11, end: 13 });
});

test('ptype and rtype: Int and Bool are accepted as a parameter type and as a result type', () => {
  assert.ok('tree' in parseText('f(a Bool,b Int)Bool{return a}'));
  assert.ok('tree' in parseText('f(a Int)Int{return a}'));
});

test('an empty program, with no tokens but EOF, is accepted', () => {
  assert.deepEqual(parseText(''), { tree: { decls: [], uses: [], types: [] } });
});

const e0003 = (start: number, end: number) => ({ error: { code: 'E0003', start, end } });

test('use util main io{print f(1)} parses to one Use and one Decl (RFC 0117 grammar)', () => {
  const r = parseText('use util main io{print f(1)}');
  assert.ok('tree' in r);
  assert.deepEqual(r.tree.uses, [{
    kind: 'use',
    name: { kind: 'ident', text: 'util', start: 4, end: 8 },
    start: 0,
    end: 8,
  }]);
  assert.deepEqual(r.tree.decls.map((d) => d.name.text), ['main']);
  assert.equal(r.tree.decls[0].name.start, 9);
});

test('use after a declaration keeps the declaration order, and uses keep source order (RFC 0117)', () => {
  const r = parseText('f(a Int)Int{return a}use b main io{}use c');
  assert.ok('tree' in r);
  assert.deepEqual(r.tree.decls.map((d) => d.name.text), ['f', 'main']);
  assert.deepEqual(r.tree.uses.map((u) => u.name.text), ['b', 'c']);
});

test('use NAME is E0003 at the keyword when a keyword is the name (RFC 0117 MD1)', () => {
  assert.deepEqual(parseText('use use main io{}'), e0003(4, 7));
});

test('use NAME is E0100 at the token when the name is not an identifier (RFC 0117 grammar)', () => {
  assert.deepEqual(parseText('use 1 main io{}'), e0100(4, 5));
});

test('use inside a block is E0100 at the keyword (RFC 0117 MD1)', () => {
  assert.deepEqual(parseText('main io{use a}'), e0100(8, 11));
});

test('kc-fail-after-io: main io fail{print 1} gives E0100 at fail, since fail is no mark (RFC 0109 L1)', () => {
  assert.deepEqual(parseText('main io fail{print 1}'), e0100(8, 12));
});

test('kc-fail-after-name: main fail{} gives E0100 at fail (RFC 0109 L1)', () => {
  assert.deepEqual(parseText('main fail{}'), e0100(5, 9));
});

test('f(n Int)Int fail{} gives E0100 at fail: the block is expected after the result type', () => {
  assert.deepEqual(parseText('f(n Int)Int fail{}'), e0100(12, 16));
});

test('f fail io{} gives E0100 at fail: no mark comes before io, and no fail mark exists', () => {
  assert.deepEqual(parseText('f fail io{}'), e0100(2, 6));
});

test('f io Int{} gives E0100 at Int: the result type comes before io (G10)', () => {
  assert.deepEqual(parseText('f io Int{}'), e0100(5, 8));
});

test('f()Int{} gives E0100 at the closing parenthesis: a parameter list is not empty (G9)', () => {
  assert.deepEqual(parseText('f()Int{}'), e0100(2, 3));
});

test('a parameter with no type gives E0100 at the token after its name (G4)', () => {
  assert.deepEqual(parseText('f(n)io{}'), e0100(3, 4));
});

// RFC 0104 G5 (RFC 0113 subtask 4): `example` follows a declaration's closing brace, or another example of it.
test('sq(n Int)Int{return n*n}example sq(3)==9 parses, with the example bound to sq (G5)', () => {
  const r = parseText('sq(n Int)Int{return n*n}example sq(3)==9');
  assert.ok('tree' in r);
  const [decl] = r.tree.decls;
  assert.equal(decl.name.text, 'sq');
  assert.equal(decl.examples.length, 1);
  assert.deepEqual([decl.examples[0].start, decl.examples[0].end], [24, 40]);
});

test('two examples after one block both bind to the declaration before them (G5)', () => {
  const r = parseText('f{}example 1==1 example 2==2 main io{}');
  assert.ok('tree' in r);
  assert.equal(r.tree.decls.length, 2);
  assert.equal(r.tree.decls[0].examples.length, 2);
  assert.equal(r.tree.decls[1].examples.length, 0);
});

test('main io example 1 gives E0100 at example: a block is expected before any example (G5)', () => {
  assert.deepEqual(parseText('main io example 1'), e0100(8, 15));
});

test('main io{example 1} gives E0100 at example: example is not a statement (G5)', () => {
  assert.deepEqual(parseText('main io{example 1}'), e0100(8, 15));
});

// RFC 0116 L3 makes rtype `Int`, `Bool` or any IDENT, so `main` after `fn` is a result type. This
// replaces the RFC 0109 G12 expectation (E0100 at main). The in-force conformance tests that still
// expect E0100 there are named in the PR body.
test('fn main io{} parses with fn as the name and main as the result type (RFC 0116 L3)', () => {
  const r = parseText('fn main io{}');
  assert.ok('tree' in r);
  assert.equal(r.tree.decls[0].name.text, 'fn');
  assert.deepEqual(r.tree.decls[0].result, { kind: 'ident', text: 'main', start: 3, end: 7 });
});

test('tdecl: type T{A|B} parses two bare tags, in order, with the declaration span from type to }', () => {
  assert.deepEqual(parseText('type T{A|B}'), {
    tree: {
      decls: [],
      uses: [],
      types: [{
        kind: 'tdecl',
        name: { kind: 'ident', text: 'T', start: 5, end: 6 },
        alts: [
          { kind: 'alt', tag: { kind: 'ident', text: 'A', start: 7, end: 8 }, fields: [], start: 7, end: 8 },
          { kind: 'alt', tag: { kind: 'ident', text: 'B', start: 9, end: 10 }, fields: [], start: 9, end: 10 },
        ],
        start: 0,
        end: 11,
      }],
    },
  });
});

test('fty: type T{A(Int,Bool)} keeps each field type as an Ident, in order (RFC 0116 D4)', () => {
  const r = parseText('type T{A(Int,Bool)}');
  assert.ok('tree' in r);
  assert.deepEqual(r.tree.types[0].alts[0].fields.map((f) => f.text), ['Int', 'Bool']);
});

test('type N{} gives E0100 at the closing brace: a type has at least one tag (D2)', () => {
  assert.deepEqual(parseText('type N{}'), e0100(7, 8));
});

test('type T{A(T)} gives E0100 at the field type T: fields are Int or Bool (D4)', () => {
  assert.deepEqual(parseText('type T{A(T)}'), e0100(9, 10));
});

test('type T{A()} gives E0100 at the closing parenthesis: a bare tag is written A (D1)', () => {
  assert.deepEqual(parseText('type T{A()}'), e0100(9, 10));
});

test('type match{A} gives E0003 at match: a keyword where a type name is needed (G3, D3)', () => {
  assert.deepEqual(parseText('type match{A}'), { error: { code: 'E0003', start: 5, end: 10 } });
});

test('type T{A|} gives E0100 at the closing brace: an alt is needed after |', () => {
  assert.deepEqual(parseText('type T{A|}'), e0100(9, 10));
});

test('a type declaration and a function may follow one another with no separator (L3 item)', () => {
  const r = parseText('type T{A}f{}');
  assert.ok('tree' in r);
  assert.deepEqual([r.tree.types.length, r.tree.decls.map((d) => d.name.text)], [1, ['f']]);
});

test('a file that ends before the block gives E0100 at EOF (G13)', () => {
  assert.deepEqual(parseText('main io'), e0100(7, 7));
});

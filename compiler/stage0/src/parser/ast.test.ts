// Tests for the AST node types (RFC 0109 Design; RFC 0104 grammar; RFC 0113 W2). The sample is the RFC 0109
// Summary program in the RFC 0113 spelling, 86 bytes, and its spans are counted by hand from byte 0. The slices
// of the source check each span against the text it should cover.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { NODE_KINDS, type Decl, type PutStmt, type Stmt } from './ast.ts';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';

const SRC = 'sq(n Int)Int{return n*n}example sq(3)==9 main io{var i=1 while i<=3{print sq(i)i=i+1}}';

const sq: Decl = {
  kind: 'decl', start: 0, end: 24,
  name: { kind: 'ident', text: 'sq', start: 0, end: 2 },
  params: [{
    kind: 'param', start: 3, end: 8,
    name: { kind: 'ident', text: 'n', start: 3, end: 4 },
    type: { kind: 'ident', text: 'Int', start: 5, end: 8 },
  }],
  result: { kind: 'ident', text: 'Int', start: 9, end: 12 },
  io: null,
  body: {
    kind: 'block', start: 12, end: 24,
    stmts: [{
      kind: 'return', start: 13, end: 23,
      value: {
        kind: 'binary', op: '*', start: 20, end: 23,
        left: { kind: 'name', text: 'n', start: 20, end: 21 },
        right: { kind: 'name', text: 'n', start: 22, end: 23 },
      },
    }],
  },
  examples: [{
    kind: 'example', start: 24, end: 40,
    expr: {
      kind: 'binary', op: '==', start: 32, end: 40,
      left: {
        kind: 'call', start: 32, end: 37,
        callee: { kind: 'ident', text: 'sq', start: 32, end: 34 },
        args: [{ kind: 'int', text: '3', start: 35, end: 36 }],
      },
      right: { kind: 'int', text: '9', start: 39, end: 40 },
    },
  }],
};

const mainWh: Stmt = {
  kind: 'while', start: 57, end: 85,
  cond: {
    kind: 'binary', op: '<=', start: 63, end: 67,
    left: { kind: 'name', text: 'i', start: 63, end: 64 },
    right: { kind: 'int', text: '3', start: 66, end: 67 },
  },
  body: {
    kind: 'block', start: 67, end: 85,
    stmts: [
      {
        kind: 'print', start: 68, end: 79,
        values: [{
          kind: 'call', start: 74, end: 79,
          callee: { kind: 'ident', text: 'sq', start: 74, end: 76 },
          args: [{ kind: 'name', text: 'i', start: 77, end: 78 }],
        }],
      },
      {
        kind: 'assign', start: 79, end: 84,
        target: { kind: 'ident', text: 'i', start: 79, end: 80 },
        value: {
          kind: 'binary', op: '+', start: 81, end: 84,
          left: { kind: 'name', text: 'i', start: 81, end: 82 },
          right: { kind: 'int', text: '1', start: 83, end: 84 },
        },
      },
    ],
  },
};

const main: Decl = {
  kind: 'decl', start: 41, end: 86,
  name: { kind: 'ident', text: 'main', start: 41, end: 45 },
  params: null,
  result: null,
  io: { start: 46, end: 48 },
  body: {
    kind: 'block', start: 48, end: 86,
    stmts: [
      {
        kind: 'var', start: 49, end: 56,
        name: { kind: 'ident', text: 'i', start: 53, end: 54 },
        value: { kind: 'int', text: '1', start: 55, end: 56 },
      },
      mainWh,
    ],
  },
  examples: [],
};

// Every node in a tree, found by walking every property. A node is an object with a kind and a start.
function nodesOf(value: unknown, out: { kind: string; start: number; end: number }[] = []) {
  if (Array.isArray(value)) {
    for (const item of value) nodesOf(item, out);
  } else if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.kind === 'string' && typeof obj.start === 'number') {
      out.push(obj as { kind: string; start: number; end: number });
    }
    for (const key of Object.keys(obj)) if (key !== 'kind') nodesOf(obj[key], out);
  }
  return out;
}

test('the sample is 86 bytes, and the declarations have the spans RFC 0109 gives them', () => {
  assert.equal(Buffer.byteLength(SRC, 'utf8'), 86);
  assert.deepEqual([sq.start, sq.end], [0, 24]);
  assert.deepEqual([main.start, main.end], [41, 86]);
  assert.deepEqual([sq.body.start, sq.body.end], [12, 24]);
  assert.deepEqual([main.body.start, main.body.end], [48, 86]);
});

test('each name and type span covers exactly its text in the sample', () => {
  assert.equal(SRC.slice(sq.name.start, sq.name.end), 'sq');
  assert.equal(SRC.slice(sq.params![0].name.start, sq.params![0].name.end), 'n');
  assert.equal(SRC.slice(sq.params![0].type.start, sq.params![0].type.end), 'Int');
  assert.equal(SRC.slice(sq.result!.start, sq.result!.end), 'Int');
  assert.equal(SRC.slice(main.name.start, main.name.end), 'main');
  assert.equal(SRC.slice(main.io!.start, main.io!.end), 'io');
});

test('the statements and expressions of the sample have the spans counted by hand', () => {
  assert.equal(SRC.slice(sq.examples[0].start, sq.examples[0].end), 'example sq(3)==9');
  assert.equal(SRC.slice(mainWh.start, mainWh.end), 'while i<=3{print sq(i)i=i+1}');
  assert.equal(SRC.slice(mainWh.cond.start, mainWh.cond.end), 'i<=3');
  assert.equal(SRC.slice(mainWh.body.start, mainWh.body.end), '{print sq(i)i=i+1}');
  assert.equal(SRC.slice(mainWh.body.stmts[0].start, mainWh.body.stmts[0].end), 'print sq(i)');
  assert.equal(SRC.slice(mainWh.body.stmts[1].start, mainWh.body.stmts[1].end), 'i=i+1');
});

test('every node of the sample has start < end, inside the source, and a kind listed once', () => {
  const nodes = [sq, main].flatMap((d) => nodesOf(d));
  assert.ok(nodes.length > 30);
  for (const node of nodes) {
    assert.ok(node.start < node.end, `${node.kind} ${node.start}..${node.end}`);
    assert.ok(node.start >= 0 && node.end <= SRC.length, `${node.kind} ${node.start}..${node.end}`);
    assert.ok((NODE_KINDS as readonly string[]).includes(node.kind), node.kind);
  }
});

test('NODE_KINDS lists each kind once, and the list has the twenty-eight kinds of the union', () => {
  assert.equal(NODE_KINDS.length, 28);
  assert.equal(new Set(NODE_KINDS).size, NODE_KINDS.length);
  for (const kind of ['decl', 'tdecl', 'alt', 'param', 'ident', 'example', 'block', 'let', 'var', 'assign',
    'call-stmt', 'print', 'if', 'while', 'return', 'int', 'bool', 'text', 'name', 'call', 'unary', 'binary']) {
    assert.ok((NODE_KINDS as readonly string[]).includes(kind), kind);
  }
});

// RFC 0130 P1: a print statement holds a list of values, one or more, each with its own span. The parser
// reads one value until subtask 3 reads the comma list, so the one-item case is parsed and the three-item
// case is built by hand.
const ONE = 'main io{print 1}';
const THREE = 'main io{print 1,2,3}';

function printOf(text: string): PutStmt {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  const stmt = parsed.tree.decls[0].body.stmts[0];
  assert.equal(stmt.kind, 'print');
  return stmt as PutStmt;
}

test('a print node with one item holds a list of one expression, with its span (RFC 0130 P1)', () => {
  assert.equal(ONE.length, 16);
  const p = printOf(ONE);
  assert.deepEqual([p.start, p.end], [8, 15]);
  assert.equal(ONE.slice(p.start, p.end), 'print 1');
  assert.deepEqual(p.values, [{ kind: 'int', text: '1', start: 14, end: 15 }]);
});

test('a print node with three items holds a list of three expressions, each with its span (RFC 0130 P1)', () => {
  assert.equal(THREE.length, 20);
  const p: PutStmt = {
    kind: 'print', start: 8, end: 19,
    values: [
      { kind: 'int', text: '1', start: 14, end: 15 },
      { kind: 'int', text: '2', start: 16, end: 17 },
      { kind: 'int', text: '3', start: 18, end: 19 },
    ],
  };
  assert.equal(THREE.slice(p.start, p.end), 'print 1,2,3');
  assert.deepEqual(p.values.map((v) => THREE.slice(v.start, v.end)), ['1', '2', '3']);
});

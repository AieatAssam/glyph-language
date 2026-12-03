// Code generation for the walking-skeleton programs (RFC 0014 subtask 6, stage 3, extended for the
// kernel forms of RFC 0105 and RFC 0109). Each declaration of the program is one wasm function; main is
// the entry, with the io effect. Int is i64 and Bool is i32 (1 for true). Generated: `let` and `var` of
// an Int value, `put` of an Int value or text, `IDENT = ARITH`, calls as statements, `if` and `wh` on a
// Bool expression (comparisons of Int, `and`, `or`, `not`, true and false, calls of Bool functions),
// `ret` as the last statement of a declaration, and declarations with Int parameters and an Int or Bool
// result. The module is a WASI command: it imports fd_write and proc_exit (through the trap runtime),
// exports memory, and exports `_start` as the function `main`.
//
// Two entry points. generateProgram reads the declarations of the RFC 0104 parser (parser/index.ts):
// each body is read from the body's tokens, which the parser has already checked.
// generate reads the old tree of parser/parse.ts, kept for the `fn main() io { print(1) }` form.
//
// Arithmetic traps through the checked functions of kernel/arith.ts (RFC 0109 E1, E2). `and` and `or`
// short-circuit (E4): the right operand is generated inside a wasm if, so it runs only when the left
// operand does not decide the result.
// ponytail: only these forms are generated. Ceiling: Int parameters only; a parenthesized Bool
// expression, Bool values in let, var or put, Bool `==` and `!=`, a let or var inside a block other
// than a declaration's own, `else if`, and a second let or var of a name are refused. Upgrade path: the
// kernel's checker and code generator replace this file one production at a time, with a conformance
// test for each.
import { Buffer } from 'node:buffer';
import { ModuleBuilder, Op, type ValTypeName } from '../../../toolkit/wasm-encoder.ts';
import { Kind, type Token } from './lexer/token.ts';
import type { Decl } from './parser/decl.ts';
import { addTrapRuntime } from './kernel/rt-trap.ts';
import { addArith, type ArithRuntime } from './kernel/arith.ts';
import { addPrintRuntime, PRINT_RESERVED_END, type PrintRuntime } from './kernel/rt-print.ts';
import { INT_MAX } from './kernel/types.ts';
import type { Program } from './parser/parse.ts';

const DATA_START = PRINT_RESERVED_END;
// One memory page (rt-trap sets the memory to one page).
const MEMORY_END = 65536;

// The wasm opcodes for the i64 comparisons (which leave an i32) and i32.eqz. The arithmetic operators
// are not opcodes: they call the checked functions of kernel/arith.ts, so overflow and division by
// zero trap with their kinds (RFC 0109 E1, E2, TR1).
const CMP_OPS = new Map<number, number>([
  [Kind.EQ, 0x51], [Kind.NE, 0x52], [Kind.LT, 0x53], [Kind.GT, 0x55], [Kind.LE, 0x57], [Kind.GE, 0x59],
]);
const I32_EQZ = 0x45;

interface Segment { offset: number; bytes: Uint8Array }
// The wasm type of a result: Int is i64, Bool is i32, and null is no result.
type Result = 'i32' | 'i64' | null;
// A declaration's function: its index, its number of Int parameters, and its result.
interface Fn { index: number; arity: number; result: Result }
// State shared by every function of the program: the functions by name, the text data, and the
// checked arithmetic functions.
interface Unit { fns: Map<string, Fn>; data: Segment[]; dataEnd: number; ar: ArithRuntime }
// A local: its index, and whether it is a var (assignable) rather than a let or a parameter.
interface Local { index: number; mutable: boolean }
// One function's state: its locals, whether it is main, its result, and whether its result is returned.
interface Scope {
  unit: Unit; locals: Map<string, Local>; next: number; isMain: boolean; result: Result; returned: boolean;
}

const LAST = 'codegen: ret is generated only as the last statement of a declaration';

// Returns the bytes of a WASI command module for the old-tree program. Throws an Error for a program
// outside the walking-skeleton shape.
export function generate(tree: Program): Uint8Array {
  const { fn } = tree;
  if (fn.name.text !== 'main') {
    throw new Error(`codegen: the function must be main, not ${fn.name.text}`);
  }
  if (fn.body === null) return wasiModule(() => new Op());
  if (fn.body.callee.text !== 'print') {
    throw new Error(`codegen: only print can be called, not ${fn.body.callee.text}`);
  }
  const value = intValue(fn.body.arg.text);
  return wasiModule((p) => new Op().i64Const(value).call(p.printInt));
}

// Returns the bytes of a WASI command module for the declarations of one program, with the tokens
// they were parsed from. Throws an Error for a program outside the shape generated so far.
export function generateProgram(tokens: readonly Token[], decls: readonly Decl[]): Uint8Array {
  const main = decls.find((d) => d.name.text === 'main');
  if (main === undefined) throw new Error(`codegen: the function must be main, not ${decls[0]?.name.text ?? ''}`);
  if (main.params !== null || main.result !== null) {
    throw new Error('codegen: main takes no parameters and has no result');
  }
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const p = addPrintRuntime(m, rt);
  const ar = addArith(m, rt);
  const unit: Unit = { fns: new Map(), data: [], dataEnd: DATA_START, ar };
  // Every function is declared before any body is emitted, so a call may name a later declaration.
  const pending: Array<{ decl: Decl; fn: Fn }> = [];
  for (const decl of decls) {
    const name = decl.name.text ?? '';
    if (unit.fns.has(name)) throw new Error(`codegen: two declarations named ${name} are not generated yet`);
    if (decl.examples.length > 0) throw new Error('codegen: examples are not generated yet');
    if (decl.params?.some((prm) => prm.type.text !== 'Int')) {
      throw new Error('codegen: only Int parameters are generated yet');
    }
    const result = resultOf(decl);
    const arity = decl.params?.length ?? 0;
    const index = m.declareFunc(Array<ValTypeName>(arity).fill('i64'), result === null ? [] : [result]);
    const fn: Fn = { index, arity, result };
    unit.fns.set(name, fn);
    pending.push({ decl, fn });
  }
  for (const { decl, fn } of pending) {
    const body = bodyOf(tokens, decl, fn, p, unit);
    m.defineFunc(fn.index, body.code, body.locals);
  }
  for (const seg of unit.data) m.addData(seg.offset, seg.bytes);
  m.exportFunc('_start', unit.fns.get('main')?.index ?? 0);
  return m.toBytes();
}

// The wasm result of a declaration: Int is i64, Bool is i32 (RFC 0109 T1, T2).
function resultOf(decl: Decl): Result {
  if (decl.result === null) return null;
  if (decl.result.text === 'Int') return 'i64';
  if (decl.result.text === 'Bool') return 'i32';
  throw new Error('codegen: only an Int or Bool result is generated yet');
}

// The tokens strictly inside a declaration's block: its statements. The body span runs from `{` to `}`.
function innerTokens(tokens: readonly Token[], decl: Decl): Token[] {
  return tokens.filter(
    (t) => t.kind !== Kind.NEWLINE && t.kind !== Kind.EOF &&
      t.start > decl.body.start && t.end < decl.body.end,
  );
}

// The code and locals of one declaration's function. Its parameters are locals 0 to arity - 1.
function bodyOf(tokens: readonly Token[], decl: Decl, fn: Fn, p: PrintRuntime, unit: Unit): { code: Op; locals: 'i64'[] } {
  const scope: Scope = {
    unit, locals: new Map(), next: 0, isMain: decl.name.text === 'main', result: fn.result, returned: false,
  };
  for (const prm of decl.params ?? []) {
    const name = prm.name.text ?? '';
    if (scope.locals.has(name)) throw new Error('codegen: a second parameter of a name is not generated yet');
    scope.locals.set(name, { index: scope.next++, mutable: false });
  }
  const code = new Op();
  emit(innerTokens(tokens, decl), p, scope, code, true);
  if (fn.result !== null && !scope.returned) throw new Error('codegen: a declaration with a result must end with ret');
  return { code, locals: Array<'i64'>(scope.next - fn.arity).fill('i64') };
}

// Emits one block's statements into code. top is true for a declaration's own block: a let is only
// generated there, and ret only ends it.
function emit(inner: readonly Token[], p: PrintRuntime, scope: Scope, code: Op, top: boolean): void {
  let i = 0;
  while (i < inner.length) {
    const t = inner[i];
    if (t.kind === Kind.KW_LET || t.kind === Kind.KW_VAR) {
      if (!top) throw new Error('codegen: a let or var inside an if block is not generated yet');
      const [name, eq] = [inner[i + 1], inner[i + 2]];
      if (name?.kind !== Kind.IDENT || eq?.kind !== Kind.ASSIGN) {
        throw new Error('codegen: only `let IDENT = ARITH` and `var IDENT = ARITH` are generated yet');
      }
      // A second let of a name is refused, not given a new local: the skeleton has no rule for
      // rebinding. Reusing the index would be a choice of meaning the RFCs do not make.
      if (scope.locals.has(name.text ?? '')) {
        throw new Error('codegen: a second let of a name is not generated yet');
      }
      // The value is emitted before the name is bound, so it cannot see the new binding (B3).
      const end = arith(inner, i + 3, p, scope, code);
      const index = scope.next++;
      scope.locals.set(name.text ?? '', { index, mutable: t.kind === Kind.KW_VAR });
      code.localSet(index);
      i = end;
    } else if (t.kind === Kind.KW_PUT) {
      const arg = inner[i + 1];
      let width = 2;
      if (arg?.kind === Kind.INT || arg?.kind === Kind.MINUS || arg?.kind === Kind.LPAREN ||
        (arg?.kind === Kind.IDENT && (scope.locals.has(arg.text ?? '') || inner[i + 2]?.kind === Kind.LPAREN))) {
        // An Int expression: its operators and any trap are those of arith, and it ends where the
        // next statement starts.
        const end = arith(inner, i + 1, p, scope, code);
        code.call(p.printInt);
        width = end - i;
      } else if (arg?.kind === Kind.TEXT) {
        // The text's bytes are placed in memory, and print_text writes them with a LF after.
        const bytes = Buffer.from(arg.text ?? '', 'utf8');
        const unit = scope.unit;
        if (unit.dataEnd + bytes.length > MEMORY_END) throw new Error('codegen: text literals do not fit in memory');
        unit.data.push({ offset: unit.dataEnd, bytes });
        code.i32Const(unit.dataEnd).i32Const(bytes.length).call(p.printText);
        unit.dataEnd += bytes.length;
      } else {
        throw new Error('codegen: only `put INT`, `put IDENT` (a let name), `put CALL` and `put TEXT` are generated yet');
      }
      i += width;
    } else if (t.kind === Kind.KW_IF) {
      i = ifStatement(inner, i, p, scope, code);
    } else if (t.kind === Kind.KW_WH) {
      i = whileStatement(inner, i, p, scope, code);
    } else if (t.kind === Kind.KW_RET) {
      // ret ends the declaration. In main a bare ret needs no code, since the module ends anyway.
      const hasValue = i + 1 < inner.length;
      if (!top || (scope.isMain && hasValue)) throw new Error(LAST);
      if (hasValue) {
        if (scope.result === null) throw new Error('codegen: a declaration with no result cannot return a value');
        const end = scope.result === 'i32' ? boolExpr(inner, i + 1, p, scope, code) : arith(inner, i + 1, p, scope, code);
        if (end !== inner.length) throw new Error(LAST);
      } else if (scope.result !== null) {
        throw new Error('codegen: a declaration with a result must return a value');
      }
      if (!scope.isMain) code.return_();
      scope.returned = true;
      i = inner.length;
    } else if (t.kind === Kind.IDENT && inner[i + 1]?.kind === Kind.ASSIGN) {
      i = assignment(inner, i, p, scope, code);
    } else if (t.kind === Kind.IDENT && inner[i + 1]?.kind === Kind.LPAREN) {
      i = call(inner, i, p, scope, code);
      if (scope.unit.fns.get(t.text ?? '')?.result) code.drop();
    } else {
      throw new Error('codegen: this statement is not generated yet');
    }
  }
}

// `IDENT = ARITH` for a var. Returns the index after the statement.
function assignment(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const target = scope.locals.get(inner[at].text ?? '');
  if (target === undefined) throw new Error('codegen: assignment to a name that no let or var binds');
  if (!target.mutable) throw new Error('codegen: only a var can be assigned');
  const end = arith(inner, at + 2, p, scope, code);
  code.localSet(target.index);
  return end;
}

// `IDENT ( [ARG {, ARG}] )`: the arguments, then the call. Returns the index after the `)`.
function call(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const name = inner[at].text ?? '';
  const fn = scope.unit.fns.get(name);
  if (fn === undefined) throw new Error(`codegen: a call to ${name}, which no declaration names, is not generated yet`);
  let i = at + 2;
  let argc = 0;
  if (inner[i]?.kind !== Kind.RPAREN) {
    for (;;) {
      i = arith(inner, i, p, scope, code);
      argc++;
      if (inner[i]?.kind !== Kind.COMMA) break;
      i++;
    }
  }
  if (inner[i]?.kind !== Kind.RPAREN) throw new Error('codegen: a call needs its closing parenthesis');
  if (argc !== fn.arity) throw new Error(`codegen: ${name} takes ${fn.arity} arguments, not ${argc}`);
  code.call(fn.index);
  return i + 1;
}

// `wh BOOL BLOCK`: a block around a loop that leaves when the condition is false.
function whileStatement(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  code.block().loop();
  const open = boolExpr(inner, at + 1, p, scope, code);
  if (inner[open]?.kind !== Kind.LBRACE) throw new Error('codegen: a wh needs a block');
  const close = closeOf(inner, open);
  code.emit(I32_EQZ).brIf(1);
  emit(inner.slice(open + 1, close), p, scope, code, false);
  code.br(0).end().end();
  return close + 1;
}

// `if BOOL BLOCK [else BLOCK]`. The condition leaves an i32 that the wasm if consumes.
function ifStatement(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const condEnd = boolExpr(inner, at + 1, p, scope, code);
  if (inner[condEnd]?.kind !== Kind.LBRACE) throw new Error('codegen: an if needs a block');
  const thenClose = closeOf(inner, condEnd);
  code.if_();
  emit(inner.slice(condEnd + 1, thenClose), p, scope, code, false);
  let next = thenClose + 1;
  if (inner[next]?.kind === Kind.KW_ELSE) {
    if (inner[next + 1]?.kind !== Kind.LBRACE) throw new Error('codegen: `else if` is not generated yet');
    const elseClose = closeOf(inner, next + 1);
    code.else_();
    emit(inner.slice(next + 2, elseClose), p, scope, code, false);
    next = elseClose + 1;
  }
  code.end();
  return next;
}

// A Bool expression: `or` over `and` over `not` over an atom (RFC 0109 E4). Leaves an i32, 1 for true,
// and returns the index after it. The right operand of `or` is generated in the else arm of an if that
// yields the left operand's truth, so it runs only when the left one does not decide the result.
function boolExpr(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  let end = boolAnd(inner, at, p, scope, code);
  while (inner[end]?.kind === Kind.KW_OR) {
    code.if_('i32').i32Const(1).else_();
    end = boolAnd(inner, end + 1, p, scope, code);
    code.end();
  }
  return end;
}

// `and`: the right operand is generated in the then arm, so it runs only when the left one is true.
function boolAnd(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  let end = boolNot(inner, at, p, scope, code);
  while (inner[end]?.kind === Kind.KW_AND) {
    code.if_('i32');
    end = boolNot(inner, end + 1, p, scope, code);
    code.else_().i32Const(0).end();
  }
  return end;
}

// `not` applies to the atom after it. A comparison is not a valid operand of `not` in any valid
// program (RFC 0109 Expressions: not binds tighter than the comparisons), so the atom is not parsed as one.
function boolNot(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  if (inner[at]?.kind !== Kind.KW_NOT) return boolAtom(inner, at, p, scope, code);
  const end = boolNot(inner, at + 1, p, scope, code);
  code.emit(I32_EQZ);
  return end;
}

// `true`, `false`, a call of a Bool function, or else a comparison of two Int expressions.
function boolAtom(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const t = inner[at];
  if (t?.kind === Kind.KW_TRUE || t?.kind === Kind.KW_FALSE) {
    code.i32Const(t.kind === Kind.KW_TRUE ? 1 : 0);
    return at + 1;
  }
  if (t?.kind === Kind.LPAREN) throw new Error('codegen: a parenthesized Bool expression is not generated yet');
  if (t?.kind === Kind.IDENT && inner[at + 1]?.kind === Kind.LPAREN && scope.unit.fns.get(t.text ?? '')?.result === 'i32') {
    return call(inner, at, p, scope, code);
  }
  return comparison(inner, at, p, scope, code);
}

// `ARITH CMP ARITH`, which leaves an i32 truth value (RFC 0109 E3). Returns the index after it.
function comparison(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const left = arith(inner, at, p, scope, code);
  const op = CMP_OPS.get(inner[left]?.kind ?? -1);
  if (op === undefined) {
    throw new Error('codegen: a Bool expression that is not a comparison, a literal or a call is not generated yet');
  }
  const end = arith(inner, left + 1, p, scope, code);
  code.emit(op);
  return end;
}

// An additive expression: + and - over multiplicative ones. Each operator calls the checked function
// of kernel/arith.ts, which traps `overflow` when the exact result does not fit (RFC 0109 E1). Leaves
// an i64 and returns the index after it.
function arith(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const ar = scope.unit.ar;
  let end = term(inner, at, p, scope, code);
  for (;;) {
    const kind = inner[end]?.kind;
    const fn = kind === Kind.PLUS ? ar.add : kind === Kind.MINUS ? ar.sub : undefined;
    if (fn === undefined) return end;
    end = term(inner, end + 1, p, scope, code);
    code.call(fn);
  }
}

// A multiplicative expression. * traps `overflow`; / and % trap `divide-by-zero`, and / traps
// `overflow` on MIN / -1 (RFC 0109 E2). The functions of kernel/arith.ts make those checks.
function term(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const ar = scope.unit.ar;
  let end = unary(inner, at, p, scope, code);
  for (;;) {
    const kind = inner[end]?.kind;
    const fn = kind === Kind.STAR ? ar.mul : kind === Kind.SLASH ? ar.div : kind === Kind.PERCENT ? ar.rem : undefined;
    if (fn === undefined) return end;
    end = unary(inner, end + 1, p, scope, code);
    code.call(fn);
  }
}

// Unary minus calls the checked negation, which traps `overflow` on the minimum (RFC 0109 E1).
function unary(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  if (inner[at]?.kind !== Kind.MINUS) return primary(inner, at, p, scope, code);
  const end = unary(inner, at + 1, p, scope, code);
  code.call(scope.unit.ar.neg);
  return end;
}

function primary(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const t = inner[at];
  if (t?.kind === Kind.INT) {
    code.i64Const(intValue(t.text ?? ''));
    return at + 1;
  }
  if (t?.kind === Kind.LPAREN) {
    const end = arith(inner, at + 1, p, scope, code);
    if (inner[end]?.kind !== Kind.RPAREN) throw new Error('codegen: a parenthesis is not closed');
    return end + 1;
  }
  if (t?.kind === Kind.IDENT && inner[at + 1]?.kind === Kind.LPAREN) {
    const fn = scope.unit.fns.get(t.text ?? '');
    if (fn !== undefined && fn.result !== 'i64') throw new Error('codegen: a declaration that does not return an Int is not an Int value');
    return call(inner, at, p, scope, code);
  }
  if (t?.kind === Kind.IDENT) {
    const local = scope.locals.get(t.text ?? '');
    if (local === undefined) throw new Error('codegen: a name that no let, var or parameter binds is not generated yet');
    code.localGet(local.index);
    return at + 1;
  }
  throw new Error('codegen: this expression is not generated yet');
}

// The index of the `}` that closes the `{` at open. The tokens are a block, whose braces balance.
function closeOf(inner: readonly Token[], open: number): number {
  let depth = 0;
  for (let j = open; j < inner.length; j++) {
    if (inner[j].kind === Kind.LBRACE) depth++;
    else if (inner[j].kind === Kind.RBRACE && --depth === 0) return j;
  }
  throw new Error('codegen: a block is not closed');
}

// The lexer keeps the digits as written. A value above INT_MAX is the checker's E0500, which does
// not reach codegen; this throw is the guard for a program that skips the checker.
function intValue(text: string): bigint {
  const value = BigInt(text);
  if (value > INT_MAX) throw new Error('codegen: an integer literal above the Int range');
  return value;
}

// A WASI command module whose `_start` is the function code returns, with the print and trap runtime.
function wasiModule(code: (p: PrintRuntime) => Op): Uint8Array {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const p = addPrintRuntime(m, rt);
  m.exportFunc('_start', m.addFunc([], [], code(p)));
  return m.toBytes();
}

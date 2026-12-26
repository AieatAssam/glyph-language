// Text values in code generation (RFC 0122 X1, X2, X7; Decisions 1 and 3). A Text value is two i32 slots:
// the byte offset and the byte length of its bytes in the program's static data. A literal's bytes are placed
// once per distinct literal, when the code that uses it is generated, so nothing is allocated at run time.
// A Text value is copied as its two slots by let, var, assignment, argument passing and return, and put of a
// Text value passes the two slots to print_text, which writes the bytes with one fd_write and LF with another.
//
// The functions here read the token shape of a Text value and emit its slots. The names and declarations it
// refers to are looked up through TextEnv, which codegen.ts builds from its own context, so this file needs
// nothing from codegen.ts at run time.
import { Buffer } from 'node:buffer';
import { Op, type ModuleBuilder } from '../../../toolkit/wasm-encoder.ts';
import { Kind, type Token } from './lexer/token.ts';

// A segment of the program's static data: its bytes, placed at offset.
export interface TextSegment { offset: number; bytes: Uint8Array }

// The static data of a program: the segments placed so far, the first free byte, the first byte that text
// literals may not reach, and the offset of each distinct literal already placed (Decision 1). module is the
// module being built, and eqFn is the index of the equality helper once it is added (Decision 2), else null.
export interface TextUnit {
  data: TextSegment[]; dataEnd: number; dataLimit: number; texts: Map<string, number>;
  module: ModuleBuilder; eqFn: number | null;
}

// What a Text value needs from the code generator: the code being emitted, the program's static data, the
// local of a name bound to Text, whether a declaration returns Text, and the generator's call of a declaration
// at a token index (its name, arguments and closing parenthesis), which returns the index after it.
export interface TextEnv {
  code: Op;
  unit: TextUnit;
  textLocal(name: string): number | undefined;
  returnsText(name: string): boolean;
  call(inner: readonly Token[], at: number): number;
}

// Pushes a literal's offset, then its length (Decision 1). The bytes are placed on first use; an empty literal
// has no bytes and only a length of 0.
export function pushTextLiteral(code: Op, unit: TextUnit, text: string): void {
  const bytes = Buffer.from(text, 'utf8');
  let offset = unit.texts.get(text);
  if (offset === undefined) {
    offset = unit.dataEnd;
    if (bytes.length > 0) {
      if (offset + bytes.length > unit.dataLimit) throw new Error('codegen: text literals do not fit in memory');
      unit.data.push({ offset, bytes });
      unit.dataEnd += bytes.length;
    }
    unit.texts.set(text, offset);
  }
  code.i32Const(offset).i32Const(bytes.length);
}

// The index of the `)` that closes the `(` at open, or -1 when none does.
function closeParen(inner: readonly Token[], open: number): number {
  let depth = 0;
  for (let j = open; j < inner.length; j++) {
    if (inner[j].kind === Kind.LPAREN) depth++;
    else if (inner[j].kind === Kind.RPAREN && --depth === 0) return j;
  }
  return -1;
}

// The index after the Text value that starts at at, or -1 when no Text value starts there. It emits nothing.
// A Text value is one primary: no operator takes Text (RFC 0122 X3), so a literal, a name, a call or a
// parenthesized one of these is the whole value.
export function textEnd(inner: readonly Token[], at: number, env: TextEnv): number {
  const t = inner[at];
  if (t?.kind === Kind.TEXT) return at + 1;
  if (t?.kind === Kind.LPAREN) {
    const close = closeParen(inner, at);
    return close !== -1 && textEnd(inner, at + 1, env) === close ? close + 1 : -1;
  }
  if (t?.kind !== Kind.IDENT) return -1;
  const name = t.text ?? '';
  if (inner[at + 1]?.kind === Kind.LPAREN) {
    const close = closeParen(inner, at + 1);
    return close !== -1 && env.returnsText(name) ? close + 1 : -1;
  }
  if (inner[at + 1]?.kind === Kind.LBRACKET) return -1;
  return env.textLocal(name) !== undefined ? at + 1 : -1;
}

// True when the value that starts at at is a Text value (RFC 0122 X2). It emits nothing.
export function isTextAt(inner: readonly Token[], at: number, env: TextEnv): boolean {
  return textEnd(inner, at, env) !== -1;
}

// A Text value at at, pushed as two slots, offset then length. Returns the index after it.
export function textExpr(inner: readonly Token[], at: number, env: TextEnv): number {
  const end = textEnd(inner, at, env);
  if (end === -1) throw new Error('codegen: a Text value is a literal, a name bound to Text, or a call that returns Text');
  const t = inner[at];
  if (t.kind === Kind.TEXT) {
    pushTextLiteral(env.code, env.unit, t.text ?? '');
  } else if (t.kind === Kind.LPAREN) {
    textExpr(inner, at + 1, env);
  } else if (inner[at + 1]?.kind === Kind.LPAREN) {
    env.call(inner, at);
  } else {
    const first = env.textLocal(t.text ?? '');
    if (first === undefined) throw new Error('codegen: a Text name is not bound');
    env.code.localGet(first).localGet(first + 1);
  }
  return end;
}

// `TEXT == TEXT` or `TEXT != TEXT` (RFC 0122 X3). Emits the comparison, which leaves a Bool, and returns the index
// after the right operand. Returns -1 and emits nothing when no Text comparison starts at at.
export function textCompare(inner: readonly Token[], at: number, env: TextEnv): number {
  const left = textEnd(inner, at, env);
  if (left === -1) return -1;
  const op = inner[left]?.kind;
  if (op !== Kind.EQ && op !== Kind.NE) return -1;
  const right = textEnd(inner, left + 1, env);
  if (right === -1) throw new Error('codegen: == and != on Text take two Text values');
  textExpr(inner, at, env);
  textExpr(inner, left + 1, env);
  env.code.call(textEqFn(env.unit));
  if (op === Kind.NE) env.code.i32Eqz();
  return right;
}

// The equality helper (Decision 2): (offset a, length a, offset b, length b) -> Bool. It compares the lengths,
// then the bytes one by one. It is added to the module on first use, so a program with no Text comparison has none.
function textEqFn(unit: TextUnit): number {
  if (unit.eqFn !== null) return unit.eqFn;
  const body = new Op()
    .localGet(1).localGet(3).i32Ne()
    .if_('i32')
      .i32Const(0)
    .else_()
      .i32Const(0).localSet(4)
      .block()
        .loop()
          .localGet(4).localGet(1).i32GeU().brIf(1)
          .localGet(0).localGet(4).i32Add().i32Load8U()
          .localGet(2).localGet(4).i32Add().i32Load8U()
          .i32Ne().if_().i32Const(0).return_().end()
          .localGet(4).i32Const(1).i32Add().localSet(4)
          .br(0)
        .end()
      .end()
      .i32Const(1)
    .end();
  unit.eqFn = unit.module.addFunc(['i32', 'i32', 'i32', 'i32'], ['i32'], body, ['i32']);
  return unit.eqFn;
}
